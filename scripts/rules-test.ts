// End-to-end check of database.rules.json and the admin engine against the Firebase emulator.
// Run: npm run test:rules   (needs firebase-tools and Java 11+, see README)
import { readFileSync } from 'node:fs';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, get, getDatabase, push, ref, serverTimestamp, set, update, type Database } from 'firebase/database';
import * as engine from '../src/admin/engine';
import { emulatorConfig, EMULATOR } from '../src/config';
import { auth as adminAuth, db as adminDb } from '../src/firebase';
import { normalizeState } from '../src/lib/state';
import type { Pack, Result } from '../src/types';

if (!EMULATOR) throw new Error('Run through npm run test:rules (vite-node --mode emulator)');

const pack = JSON.parse(readFileSync('packs/anime-quest-4.json', 'utf8')) as Pack;
const R = Object.fromEntries(pack.rounds.map((r, i) => [r.id, i])) as Record<string, number>;
let failures = 0;
let checks = 0;

async function expectOk(label: string, p: PromiseLike<unknown>) {
  checks++;
  try {
    await p;
    console.log(`  ok    ${label}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL  ${label}: expected success, got ${(e as Error).message}`);
  }
}

async function expectDenied(label: string, p: PromiseLike<unknown>) {
  checks++;
  try {
    await p;
    failures++;
    console.log(`  FAIL  ${label}: expected PERMISSION_DENIED, but it went through`);
  } catch {
    console.log(`  ok    ${label} (denied)`);
  }
}

function check(label: string, cond: boolean, detail = '') {
  checks++;
  if (cond) console.log(`  ok    ${label}`);
  else {
    failures++;
    console.log(`  FAIL  ${label} ${detail}`);
  }
}

interface Client {
  app: FirebaseApp;
  db: Database;
  uid: string;
  name: string;
  team: string;
}

async function makePlayer(name: string, team: string): Promise<Client> {
  const app = initializeApp(emulatorConfig, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getDatabase(app);
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  const cred = await signInAnonymously(auth);
  return { app, db, uid: cred.user.uid, name, team };
}

const r = (c: Client, p: string) => ref(c.db, `v4/${p}`);
const answer = (c: Client, qKey: string, value: string) =>
  set(r(c, `answers/${qKey}/${c.team}`), { value, by: c.uid, name: c.name, at: serverTimestamp() });
const state = async () => normalizeState((await get(ref(adminDb, 'v4/live/state'))).val())!;
const results = async (qKey: string) => (await get(ref(adminDb, `v4/results/${qKey}`))).val() as Record<string, Result>;

async function main() {
  console.log('Admin');
  const cred = await createUserWithEmailAndPassword(adminAuth, 'host@example.test', 'test-password');
  const anon = await makePlayer('Аноним', 't1');
  await expectDenied('anyone can not make himself admin', set(ref(anon.db, `admins/${anon.uid}`), true));
  // The emulator's "owner" token bypasses rules — the same as adding the record in the Firebase console.
  await fetch(`http://127.0.0.1:9000/admins/${cred.user.uid}.json?ns=demo-anime-quest-default-rtdb`, {
    method: 'PUT',
    headers: { Authorization: 'Bearer owner' },
    body: 'true',
  });
  await expectOk('admin loads the pack', engine.loadPack(pack));
  await expectOk('admin creates teams', engine.setupTeams(['Акацуки', 'Соломенные шляпы']));
  await expectOk('admin opens the lobby', engine.openLobby());

  console.log('Secrets');
  await expectDenied('player reads the pack with answers', get(r(anon, 'secret/pack')));
  await expectDenied('player reads the judge', get(r(anon, 'judge')));
  await expectDenied('player writes the game state', set(r(anon, 'live/state/phase'), 'final'));
  await expectDenied('player writes results', set(r(anon, 'results/r0q0/t1'), { points: 100 }));
  await expectDenied('player adjusts scores', push(r(anon, 'adjust/t1'), 100));
  await expectDenied('player reads old v1-v3 data', get(ref(anon.db, 'gameState')));
  await expectOk('player reads rounds meta', get(r(anon, 'rounds')));

  console.log('Players');
  const p1 = await makePlayer('Наруто', 't1');
  const p2 = await makePlayer('Саске', 't1');
  const p3 = await makePlayer('Луффи', 't2');
  await expectDenied('join a team that does not exist', set(r(p1, `players/${p1.uid}`), { name: 'Наруто', team: 't9' }));
  await expectDenied('register someone else', set(r(p1, `players/${p2.uid}`), { name: 'X', team: 't1' }));
  await expectDenied('name longer than 24', set(r(p1, `players/${p1.uid}`), { name: 'x'.repeat(30), team: 't1' }));
  for (const p of [p1, p2, p3]) await expectOk(`${p.name} joins ${p.team}`, set(r(p, `players/${p.uid}`), { name: p.name, team: p.team }));
  await expectOk('change team in the lobby', set(r(p2, `players/${p2.uid}`), { name: 'Саске', team: 't1' }));

  console.log('Choice question');
  await engine.startRound(pack, R.truth);
  await engine.startQuestion(pack, R.truth, 0);
  const qChoice = 'r2q0';
  check('qKey of round 2', (await state()).qKey === qChoice);
  await expectDenied('change team during the game', set(r(p1, `players/${p1.uid}`), { name: 'Наруто', team: 't2' }));
  await expectOk('p1 answers for t1', answer(p1, qChoice, '0'));
  await expectDenied('p2 overwrites the team answer', answer(p2, qChoice, '1'));
  await expectDenied('p1 answers for the other team', set(r(p1, `answers/${qChoice}/t2`), { value: '1', by: p1.uid, name: 'x', at: serverTimestamp() }));
  await expectDenied('fake author', set(r(p3, `answers/${qChoice}/t2`), { value: '1', by: p1.uid, name: 'x', at: serverTimestamp() }));
  await expectDenied('fake time', set(r(p3, `answers/${qChoice}/t2`), { value: '1', by: p3.uid, name: 'x', at: 1 }));
  await expectOk('p3 answers for t2', answer(p3, qChoice, '1'));
  await expectDenied('t2 reads the answer of t1', get(r(p3, `answers/${qChoice}/t1`)));
  await expectOk('t1 teammate sees the team answer', get(r(p2, `answers/${qChoice}/t1`)));
  await engine.finishTimerNow(pack, await state());
  const s1 = await state();
  check('choice is revealed automatically', s1.phase === 'pause' && s1.revealed, JSON.stringify(s1));
  const res1 = await results(qChoice);
  check('choice scoring t1=+1 t2=0', res1?.t1?.points === 1 && res1?.t2?.points === 0, JSON.stringify(res1));

  console.log('Timing');
  await engine.startQuestion(pack, R.truth, 1);
  await update(ref(adminDb, 'v4/live/state'), { startedAt: Date.now() - 60_000 });
  await expectDenied('answer after the timer', answer(p1, 'r2q1', '0'));
  await engine.startQuestion(pack, R.truth, 1);
  await engine.setPaused(await state(), true);
  await expectDenied('answer during a pause', answer(p1, 'r2q1', '0'));
  await engine.setPaused(await state(), false);
  await expectOk('answer after resume', answer(p1, 'r2q1', '0'));
  await expectDenied('answer to a question that is not current', answer(p3, 'r2q5', '0'));

  console.log('Order question');
  await engine.startQuestion(pack, R.timeline, 0);
  await expectDenied('player reads the shuffle', get(r(p1, 'secret/shuffle/r6q0')));
  const shuffle = (await get(ref(adminDb, 'v4/secret/shuffle/r6q0'))).val() as number[];
  const perfect = [0, 1, 2, 3].map((pos) => shuffle.indexOf(pos)).join(',');
  await expectOk('t1 sends the right order', answer(p1, 'r6q0', perfect));
  await engine.finishTimerNow(pack, await state());
  check('order: full match gives +3', (await results('r6q0'))?.t1?.points === 3, JSON.stringify(await results('r6q0')));

  console.log('Clues question');
  await engine.startQuestion(pack, R.clues, 0);
  const clues0 = (await get(r(p1, 'clues/r1q0'))).val();
  check('first clue is out at start, the rest are hidden', clues0 && Object.keys(clues0).length === 1, JSON.stringify(clues0));
  await expectOk('t1 answers on clue 1', answer(p1, 'r1q0', 'атака титанов'));
  await expectOk('t2 answers with an unknown spelling', answer(p3, 'r1q0', 'Титаны'));
  await engine.finishTimerNow(pack, await state());
  check('undecided answer waits for the admin', (await state()).revealed === false);
  await engine.setJudge(pack, 'r1q0', 't2', { correct: false });
  await engine.revealCurrent(pack, await state());
  const res2 = await results('r1q0');
  check('clues: t1 +4, t2 -1', res2?.t1?.points === 4 && res2?.t2?.points === -1, JSON.stringify(res2));
  await engine.setJudge(pack, 'r1q0', 't2', { correct: true });
  check('re-judging after reveal recounts', (await results('r1q0'))?.t2?.points === 4);

  console.log('Akinator');
  await engine.startQuestion(pack, R.akinator, 0);
  const akq = (c: Client, i: number, text: string) =>
    set(r(c, `akq/r5q0/${c.team}/q${i}`), { text, by: c.uid, name: c.name, at: serverTimestamp() });
  await expectOk('t1 asks a question', akq(p1, 0, 'Это сёнэн?'));
  await expectDenied('teammate overwrites the question slot', akq(p2, 0, 'Другой вопрос'));
  await expectOk('teammate asks the next one', akq(p2, 1, 'Там есть вампиры?'));
  await expectDenied('question slot beyond the limit', akq(p2, 100, 'Ещё?'));
  await expectDenied('t2 reads t1 questions', get(r(p3, 'akq/r5q0/t1')));
  await expectDenied('player answers as Akinator', set(r(p1, 'aka/r5q0/t1/q0'), 'ДА'));
  await expectOk('admin answers', engine.answerAkinator('r5q0', 't1', 'q0', 'ДА'));
  check('t1 sees the reply', (await get(r(p1, 'aka/r5q0/t1/q0'))).val() === 'ДА');
  await expectOk('t1 guesses', answer(p1, 'r5q0', 'ДжоДжо'));
  await expectDenied('no questions after the guess', akq(p1, 2, 'А теперь?'));
  await engine.finishTimerNow(pack, await state());
  check('akinator: 2 questions → +4', (await results('r5q0'))?.t1?.points === 4, JSON.stringify(await results('r5q0')));

  console.log('Bets');
  await engine.startQuestion(pack, R.final, 0);
  check('prompt hidden during bets', !(await get(r(p1, 'live/question/prompt'))).exists());
  await expectDenied('answer during the bet stage', answer(p1, 'r8q0', 'Рюк'));
  const bet = (c: Client, value: number) => set(r(c, `bets/r8q0/${c.team}`), { value, by: c.uid, at: serverTimestamp() });
  await expectDenied('absurd bet', bet(p3, 5000));
  await expectOk('t1 bets 2', bet(p1, 2));
  await expectDenied('teammate changes the bet', bet(p2, 0));
  await expectOk('t2 bets 3', bet(p3, 3));
  await engine.finishTimerNow(pack, await state());
  check('prompt shown after bets', (await get(r(p1, 'live/question/prompt'))).exists());
  await expectDenied('late bet', bet(p2, 1));
  await expectOk('t1 answers', answer(p1, 'r8q0', 'Рюк'));
  await engine.finishTimerNow(pack, await state());
  const res3 = await results('r8q0');
  check('bets: t1 +2, t2 without answer -3', res3?.t1?.points === 2 && res3?.t2?.points === -3, JSON.stringify(res3));

  console.log('Chat');
  const msg = (c: Client, p: string, name: string) => push(r(c, p), { uid: c.uid, name, text: 'привет', at: serverTimestamp() });
  await expectOk('global chat', msg(p1, 'chat/global', p1.name));
  await expectDenied('chat with a fake name', msg(p1, 'chat/global', 'Ведущий'));
  await expectOk('team chat', msg(p1, 'chat/teams/t1', p1.name));
  await expectDenied('write into another team chat', msg(p3, 'chat/teams/t1', p3.name));
  await expectDenied('read another team chat', get(r(p3, 'chat/teams/t1')));
  await expectDenied('anonymous without a team writes in chat', msg(anon, 'chat/global', anon.name));

  console.log('Kick and ban');
  await engine.kickPlayer(p2.uid, true);
  await expectDenied('banned player joins again', set(r(p2, `players/${p2.uid}`), { name: 'Саске', team: 't1' }));

  console.log('Reset');
  await expectOk('admin resets the game', engine.resetGame(true));
  check('results cleared', !(await get(ref(adminDb, 'v4/results'))).exists());

  for (const c of [anon, p1, p2, p3]) await deleteApp(c.app);
  console.log(`\n${checks - failures}/${checks} checks passed`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
