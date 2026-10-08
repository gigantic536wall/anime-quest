import { get, push, remove, runTransaction, set, update, serverTimestamp } from 'firebase/database';
import { dbRef, path, qKeyOf } from '../firebase';
import { computeScores, serverNow } from '../hooks';
import { displayValue, isJudgedType, questionTime, scoreQuestion, betCap } from '../lib/scoring';
import { normalizeState } from '../lib/state';
import type {
  AkinatorQuestion,
  Answer,
  Judge,
  LiveState,
  Pack,
  PackRound,
  PublicQuestion,
  Result,
  Reveal,
  RoundMeta,
  Team,
} from '../types';

const TEAM_COLORS = ['#f43f5e', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16'];
/** Seconds after the timer while late answers are still accepted (network lag). */
const CLOSE_GRACE_MS = 1200;

/** Firebase rejects undefined values: drop them. */
function clean<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

function parseQKey(qKey: string): { r: number; q: number } | null {
  const m = /^r(\d+)q(\d+)$/.exec(qKey);
  return m ? { r: Number(m[1]), q: Number(m[2]) } : null;
}

function shuffled(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // A shuffle that keeps the correct order would give the answer away.
  if (n > 1 && a.every((v, i) => v === i)) [a[0], a[1]] = [a[1], a[0]];
  return a;
}

const baseState = (): LiveState => ({
  phase: 'lobby',
  round: 0,
  q: 0,
  qKey: '',
  stage: null,
  startedAt: 0,
  duration: 0,
  paused: false,
  pausedElapsed: 0,
  revealed: false,
  pauseEndsAt: null,
  showBoard: false,
});

function roundMeta(r: PackRound): RoundMeta {
  return {
    title: r.title,
    description: r.description,
    type: r.type,
    count: r.questions.length,
    scored: r.scored !== false,
    reveal: r.reveal ?? 'each',
  };
}

// ===== Setup =====

export async function loadPack(pack: Pack): Promise<void> {
  const rounds: RoundMeta[] = pack.rounds.map(roundMeta);
  await update(dbRef(''), {
    [path.pack]: pack,
    [path.rounds]: rounds,
    [path.funFacts]: pack.funFacts ?? null,
  });
}

export async function setupTeams(names: string[]): Promise<void> {
  const teams: Record<string, Team> = {};
  names.forEach((name, i) => {
    teams[`t${i + 1}`] = { name: name.trim() || `Команда ${i + 1}`, color: TEAM_COLORS[i % TEAM_COLORS.length], order: i };
  });
  await set(dbRef(path.teams), teams);
}

export async function openLobby(): Promise<void> {
  await set(dbRef(path.state), baseState());
}

export async function kickPlayer(uid: string, ban: boolean): Promise<void> {
  await update(dbRef(''), { [`${path.players}/${uid}`]: null, ...(ban ? { [`${path.banned}/${uid}`]: true } : {}) });
}

export async function unbanAll(): Promise<void> {
  await remove(dbRef(path.banned));
}

/** Clears the game. Teams, the pack and (optionally) players stay. */
export async function resetGame(keepPlayers: boolean): Promise<void> {
  await update(dbRef(''), {
    live: { state: baseState() },
    answers: null,
    bets: null,
    clues: null,
    akq: null,
    aka: null,
    reveals: null,
    results: null,
    adjust: null,
    judge: null,
    'secret/shuffle': null,
    chat: null,
    ...(keepPlayers ? {} : { players: null, banned: null }),
  });
}

// ===== Flow =====

export async function startRound(pack: Pack, r: number): Promise<void> {
  const round = pack.rounds[r];
  await update(dbRef(''), {
    [path.state]: { ...baseState(), phase: 'intro', round: r },
    [path.round]: roundMeta(round),
    [path.question]: null,
    [path.answered]: null,
  });
}

function buildPublicQuestion(pack: Pack, r: number, q: number, stage: 'bet' | 'answer' | null, order?: number[]): PublicQuestion {
  const round = pack.rounds[r];
  const qq = round.questions[q];
  const hidePrompt = stage === 'bet';
  return clean<PublicQuestion>({
    type: round.type,
    round: r,
    q,
    total: round.questions.length,
    prompt: hidePrompt ? undefined : qq.prompt,
    topic: qq.topic,
    emoji: hidePrompt ? undefined : qq.emoji,
    image: hidePrompt ? undefined : qq.image,
    audio: hidePrompt ? undefined : qq.audio,
    video: hidePrompt ? undefined : qq.video,
    options: qq.options,
    items: order && qq.items ? order.map((i) => qq.items![i]) : undefined,
    cluesTotal: qq.clues?.length,
    cluePoints: round.type === 'clues' ? round.cluePoints ?? [4, 3, 2, 1] : undefined,
    maxQuestions: round.type === 'akinator' ? round.maxQuestions ?? 8 : undefined,
    points: round.scored === false ? 0 : qq.points ?? round.points,
  });
}

/** Starts (or restarts) question q of round r. Restart clears what teams sent for it. */
export async function startQuestion(pack: Pack, r: number, q: number): Promise<void> {
  const round = pack.rounds[r];
  const qq = round.questions[q];
  const qKey = qKeyOf(r, q);
  const stage = round.type === 'bet' ? 'bet' : null;
  const order = round.type === 'order' ? shuffled(qq.items!.length) : undefined;
  const duration = (stage === 'bet' ? qq.betTime ?? 30 : questionTime(round, qq)) * 1000;

  const updates: Record<string, unknown> = {
    [path.answers(qKey)]: null,
    [path.bets(qKey)]: null,
    [path.clues(qKey)]: null,
    [`akq/${qKey}`]: null,
    [`aka/${qKey}`]: null,
    [path.judge(qKey)]: null,
    [path.reveal(qKey)]: null,
    [path.result(qKey)]: null,
    [path.shuffle(qKey)]: order ?? null,
    [path.answered]: null,
    [path.round]: roundMeta(round),
    [path.question]: buildPublicQuestion(pack, r, q, stage, order),
    [path.state]: {
      ...baseState(),
      phase: 'question',
      round: r,
      q,
      qKey,
      stage,
      startedAt: serverNow(),
      duration,
    } satisfies LiveState,
  };
  if (round.type === 'clues' && qq.clues?.length) {
    const c = qq.clues[0];
    updates[path.clues(qKey)] = { 0: clean({ text: c.text, image: c.image, at: serverTimestamp() }) };
  }
  await update(dbRef(''), updates);
}

/** Publishes clues that are due. `published` — how many are already out. */
export async function publishDueClues(pack: Pack, state: LiveState, published: number, now: number): Promise<void> {
  const qq = pack.rounds[state.round]?.questions[state.q];
  if (!qq?.clues) return;
  const elapsed = state.paused ? state.pausedElapsed : now - state.startedAt;
  let due = 0;
  let t = 0;
  for (const c of qq.clues) {
    if (elapsed >= t) due++;
    t += c.time * 1000;
  }
  for (let i = published; i < due; i++) {
    const c = qq.clues[i];
    await set(dbRef(`${path.clues(state.qKey)}/${i}`), clean({ text: c.text, image: c.image, at: serverTimestamp() }));
  }
}

/** Moves the state only when it still matches `expect` (protects from double clicks and two admin tabs). */
async function transition(expect: Partial<LiveState>, next: (cur: LiveState) => LiveState): Promise<boolean> {
  const res = await runTransaction(dbRef(path.state), (raw: Partial<LiveState> | null) => {
    const cur = normalizeState(raw);
    if (!cur) return raw;
    for (const [k, v] of Object.entries(expect)) if ((cur as unknown as Record<string, unknown>)[k] !== v) return undefined;
    return next(cur);
  });
  return res.committed;
}

/** Timer of the current question (or bet stage) is over. */
export async function closeQuestion(pack: Pack, state: LiveState): Promise<void> {
  const round = pack.rounds[state.round];
  const qq = round.questions[state.q];

  if (state.stage === 'bet') {
    const ok = await transition({ phase: 'question', qKey: state.qKey, stage: 'bet' }, (cur) => ({
      ...cur,
      stage: 'answer',
      startedAt: serverNow(),
      duration: questionTime(round, qq) * 1000,
      paused: false,
      pausedElapsed: 0,
    }));
    if (ok) await set(dbRef(path.question), buildPublicQuestion(pack, state.round, state.q, 'answer'));
    return;
  }

  const ok = await transition({ phase: 'question', qKey: state.qKey, stage: state.stage }, (cur) => ({
    ...cur,
    phase: 'pause',
    paused: false,
    pausedElapsed: 0,
    revealed: false,
    pauseEndsAt: null,
  }));
  if (!ok) return;

  const pauseMs = (round.pause ?? 10) * 1000;
  if ((round.reveal ?? 'each') === 'end') {
    await update(dbRef(path.state), { pauseEndsAt: serverNow() + pauseMs });
    return;
  }
  // Reveal right away when nothing waits for the admin's verdict.
  const results = await computeResults(pack, state.round, state.q);
  const undecided = Object.values(results).some((r) => r.value !== null && r.correct === null);
  if (!isJudgedType(round.type) || !undecided) await revealCurrent(pack, state);
}

/** Pause phase: show the answer and start the countdown to the next question. */
export async function revealCurrent(pack: Pack, state: LiveState): Promise<void> {
  await publish(pack, state.round, state.q);
  const pauseMs = (pack.rounds[state.round].pause ?? 10) * 1000;
  await update(dbRef(path.state), { revealed: true, pauseEndsAt: serverNow() + pauseMs });
}

/** Leaves the pause: next question, review or the end of the round. */
export async function advance(pack: Pack, state: LiveState): Promise<void> {
  const round = pack.rounds[state.round];
  const reveal = round.reveal ?? 'each';
  if (state.phase !== 'pause') return;
  const ok = await transition({ phase: 'pause', qKey: state.qKey }, (cur) => ({ ...cur, pauseEndsAt: null, paused: false }));
  if (!ok) return;
  if (reveal === 'each' && !state.revealed) await publish(pack, state.round, state.q);
  // The admin may have jumped elsewhere meanwhile: never overwrite that.
  const now = normalizeState((await get(dbRef(path.state))).val());
  if (now?.phase !== 'pause' || now.qKey !== state.qKey) return;

  if (state.q + 1 < round.questions.length) await startQuestion(pack, state.round, state.q + 1);
  else if (reveal === 'end') await showReview(pack, state.round, 0);
  else await endRound(state.round);
}

export async function showReview(pack: Pack, r: number, q: number): Promise<void> {
  await publish(pack, r, q);
  await update(dbRef(''), {
    [path.question]: null,
    [path.state]: { ...baseState(), phase: 'review', round: r, q, qKey: qKeyOf(r, q) } satisfies LiveState,
  });
}

export async function reviewNext(pack: Pack, state: LiveState): Promise<void> {
  const count = pack.rounds[state.round].questions.length;
  if (state.q + 1 < count) await showReview(pack, state.round, state.q + 1);
  else await endRound(state.round);
}

export async function reviewPrev(pack: Pack, state: LiveState): Promise<void> {
  if (state.q > 0) await showReview(pack, state.round, state.q - 1);
}

export async function endRound(r: number): Promise<void> {
  await update(dbRef(''), {
    [path.question]: null,
    [path.state]: { ...baseState(), phase: 'roundEnd', round: r } satisfies LiveState,
  });
}

export async function finishGame(): Promise<void> {
  await update(dbRef(''), { [path.question]: null, [path.state]: { ...baseState(), phase: 'final' } });
}

// ===== Admin controls =====

export async function setPaused(state: LiveState, paused: boolean): Promise<void> {
  const now = serverNow();
  if (paused === state.paused) return;
  if (paused) {
    let pausedElapsed = 0;
    if (state.phase === 'question') pausedElapsed = now - state.startedAt;
    else if (state.phase === 'pause' && state.pauseEndsAt) pausedElapsed = Math.max(0, state.pauseEndsAt - now);
    await update(dbRef(path.state), { paused: true, pausedElapsed });
  } else {
    const patch: Partial<LiveState> = { paused: false, pausedElapsed: 0 };
    if (state.phase === 'question') patch.startedAt = now - state.pausedElapsed;
    else if (state.phase === 'pause' && state.pauseEndsAt) patch.pauseEndsAt = now + state.pausedElapsed;
    await update(dbRef(path.state), patch);
  }
}

export async function addTime(state: LiveState, seconds: number): Promise<void> {
  if (state.phase !== 'question') return;
  await update(dbRef(path.state), { duration: Math.max(1000, state.duration + seconds * 1000) });
}

export async function finishTimerNow(pack: Pack, state: LiveState): Promise<void> {
  if (state.phase !== 'question') return;
  const elapsed = state.paused ? state.pausedElapsed : serverNow() - state.startedAt;
  await update(dbRef(path.state), { duration: Math.max(0, elapsed), paused: false, startedAt: serverNow() - elapsed });
  await closeQuestion(pack, { ...state, paused: false });
}

export async function toggleBoard(state: LiveState): Promise<void> {
  await update(dbRef(path.state), { showBoard: !state.showBoard });
}

export async function adjustScore(team: string, delta: number): Promise<void> {
  await push(dbRef(`${path.adjust}/${team}`), delta);
}

export async function setJudge(pack: Pack, qKey: string, team: string, judge: Judge | null): Promise<void> {
  await set(dbRef(`${path.judge(qKey)}/${team}`), judge ? clean(judge) : null);
  // Already published → recount, so scores follow the new verdict.
  const parsed = parseQKey(qKey);
  if (parsed && (await get(dbRef(path.reveal(qKey)))).exists()) await publish(pack, parsed.r, parsed.q);
}

export async function answerAkinator(qKey: string, team: string, qid: string, reply: string): Promise<void> {
  await set(dbRef(`${path.aka(qKey, team)}/${qid}`), reply);
}

/** Mirrors which teams already answered (players can't read other teams' answers). */
export async function syncAnswered(teamIds: string[]): Promise<void> {
  await set(dbRef(path.answered), teamIds.length ? Object.fromEntries(teamIds.map((t) => [t, true])) : null);
}

// ===== Results =====

async function computeResults(pack: Pack, r: number, q: number): Promise<Record<string, Result>> {
  const round: PackRound = pack.rounds[r];
  const qq = round.questions[q];
  const qKey = qKeyOf(r, q);
  const [teams, answers, judge, shuffle, clues, akq, bets, results, adjust] = await Promise.all(
    [path.teams, path.answers(qKey), path.judge(qKey), path.shuffle(qKey), path.clues(qKey), `akq/${qKey}`, path.bets(qKey), path.results, path.adjust].map(
      async (p) => (await get(dbRef(p))).val(),
    ),
  );
  const teamIds = Object.keys((teams as Record<string, Team>) ?? {});
  const akqByTeam = (akq ?? {}) as Record<string, Record<string, AkinatorQuestion>>;
  const betsByTeam = (bets ?? {}) as Record<string, { value: number }>;
  const res = scoreQuestion(round, qq, {
    teams: teamIds,
    answers: (answers ?? {}) as Record<string, Answer>,
    judge: (judge ?? {}) as Record<string, Judge>,
    shuffle: shuffle ?? undefined,
    clueTimes: Object.values((clues ?? {}) as Record<string, { at: number }>).map((c) => c.at),
    askedTimes: Object.fromEntries(Object.entries(akqByTeam).map(([t, list]) => [t, Object.values(list ?? {}).map((x) => x.at)])),
    bets: Object.fromEntries(Object.entries(betsByTeam).map(([t, b]) => [t, b.value])),
    scores: computeScores(teamIds, results, adjust, qKey),
  });
  const shown = shuffle && qq.items ? (shuffle as number[]).map((i) => qq.items![i]) : undefined;
  for (const r of Object.values(res)) if (r.value !== null) r.value = displayValue(round.type, r.value, qq.options, shown);
  return res;
}

/** Writes the public answer and the teams' points for question q of round r. */
export async function publish(pack: Pack, r: number, q: number): Promise<void> {
  const round = pack.rounds[r];
  const qq = round.questions[q];
  const qKey = qKeyOf(r, q);
  const results = await computeResults(pack, r, q);
  const reveal = clean<Reveal>({
    round: r,
    q,
    type: round.type,
    prompt: qq.prompt,
    topic: qq.topic,
    emoji: qq.emoji,
    image: qq.image,
    answer: qq.answer,
    explain: qq.explain,
    options: qq.options,
    correct: qq.correct,
    number: qq.number,
    items: qq.items,
  });
  await update(dbRef(''), {
    [path.reveal(qKey)]: reveal,
    [path.result(qKey)]: Object.fromEntries(Object.entries(results).map(([t, v]) => [t, clean(v)])),
  });
}

export { betCap, CLOSE_GRACE_MS };
