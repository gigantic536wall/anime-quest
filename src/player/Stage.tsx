import { Pause } from 'lucide-react';
import { sortedTeams, useScores, useServerNow, useVal } from '../hooks';
import { betCap, DEFAULT_MAX_QUESTIONS } from '../lib/scoring';
import type { Answer, LiveState, PublicClue, PublicQuestion, RoundMeta, Team } from '../types';
import { FunFact, Leaderboard, RevealCard } from '../ui/Board';
import { Card, Media, pauseRemainingMs, remainingMs, TeamDot, TimerBar, TYPE_LABEL } from '../ui/common';
import { AkinatorPanel, BetAnswer, ChoiceAnswer, LockedAnswer, NumberAnswer, OrderAnswer, TextAnswer, type Me } from './answers';

function RoundBadge({ round, q }: { round: RoundMeta | null | undefined; q?: number }) {
  if (!round) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-white/60">
      <span className="font-semibold text-violet-300">{round.title}</span>
      {q !== undefined && (
        <span>
          · вопрос {q + 1} из {round.count}
        </span>
      )}
    </div>
  );
}

function Clues({ qKey, total, points }: { qKey: string; total: number; points: number[] }) {
  const clues = useVal<Record<string, PublicClue>>(`clues/${qKey}`);
  const list = Object.entries(clues ?? {}).sort((a, b) => Number(a[0]) - Number(b[0]));
  return (
    <div className="flex flex-col gap-2">
      {list.map(([i, c]) => (
        <div key={i} className="animate-reveal-pop flex gap-3 rounded-2xl bg-white/5 px-4 py-3">
          <span className="shrink-0 rounded-xl bg-violet-600/60 px-2 py-0.5 text-sm font-bold">{Number(i) + 1}</span>
          <div className="flex flex-1 flex-col gap-2">
            {c.text && <span className="text-lg">{c.text}</span>}
            {c.image && <Media image={c.image} />}
          </div>
        </div>
      ))}
      {list.length < total && (
        <div className="text-center text-sm text-white/50">
          Следующая подсказка скоро. Сейчас за верный ответ: <b className="text-white">+{points[Math.min(Math.max(list.length - 1, 0), points.length - 1)] ?? 0}</b>
        </div>
      )}
    </div>
  );
}

function AnsweredTeams() {
  const answered = useVal<Record<string, boolean>>('live/answered');
  const teams = useVal<Record<string, Team>>('teams');
  const list = sortedTeams(teams);
  if (!list.length) return null;
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {list.map(([id, t]) => (
        <span key={id} className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${answered?.[id] ? 'bg-emerald-500/25' : 'bg-white/5 text-white/40'}`}>
          <TeamDot color={t.color} />
          {t.name} {answered?.[id] ? '✓' : ''}
        </span>
      ))}
    </div>
  );
}

function QuestionStage({ state, me }: { state: LiveState; me: Me | null }) {
  const now = useServerNow();
  const question = useVal<PublicQuestion>('live/question');
  const round = useVal<RoundMeta>('live/round');
  const myAnswer = useVal<Answer>(me ? `answers/${state.qKey}/${me.team}` : null);
  const teams = useVal<Record<string, Team>>('teams');
  const scores = useScores(Object.keys(teams ?? {}));
  if (!question) return null;

  const timeUp = remainingMs(state, now) <= 0;
  const disabled = timeUp || state.paused;
  const betStage = state.stage === 'bet';

  let input = null;
  if (me && !myAnswer) {
    if (betStage) input = <BetAnswer qKey={state.qKey} me={me} disabled={disabled} cap={betCap(scores[me.team] ?? 0)} />;
    else if (question.type === 'choice') input = <ChoiceAnswer qKey={state.qKey} me={me} disabled={disabled} options={question.options ?? []} />;
    else if (question.type === 'number') input = <NumberAnswer qKey={state.qKey} me={me} disabled={disabled} />;
    else if (question.type === 'order') input = <OrderAnswer key={state.qKey} qKey={state.qKey} me={me} disabled={disabled} items={question.items ?? []} />;
    else
      input = (
        <TextAnswer
          key={state.qKey}
          qKey={state.qKey}
          me={me}
          disabled={disabled}
          placeholder={question.type === 'akinator' ? 'Догадка: название аниме (одна попытка!)' : 'Ваш ответ'}
        />
      );
  }

  return (
    <div className="flex flex-col gap-4">
      <RoundBadge round={round} q={state.q} />
      <TimerBar state={state} now={now} />
      <Card className="flex flex-col gap-4">
        {question.topic && (
          <div className="text-center">
            <div className="text-sm uppercase tracking-wider text-white/50">Тема</div>
            <div className="text-2xl font-bold">{question.topic}</div>
          </div>
        )}
        {betStage && <div className="text-center text-white/70">Сначала ставка — вопрос появится после неё.</div>}
        {question.emoji && <div className="text-center text-6xl leading-tight sm:text-7xl">{question.emoji}</div>}
        {question.prompt && <div className="whitespace-pre-line text-center text-xl font-semibold sm:text-2xl">{question.prompt}</div>}
        <Media image={question.image} audio={question.audio} video={question.video} />
        {question.type === 'clues' && (
          <Clues qKey={state.qKey} total={question.cluesTotal ?? 0} points={question.cluePoints ?? [4, 3, 2, 1]} />
        )}
      </Card>

      {me && question.type === 'akinator' && (
        <Card>
          <AkinatorPanel
            qKey={state.qKey}
            me={me}
            disabled={disabled}
            maxQuestions={question.maxQuestions ?? DEFAULT_MAX_QUESTIONS}
            guessed={!!myAnswer}
          />
        </Card>
      )}

      {me && (
        <Card>
          {myAnswer ? (
            <LockedAnswer answer={myAnswer} question={question} me={me} />
          ) : timeUp ? (
            <div className="text-center text-lg text-white/60">Время вышло</div>
          ) : (
            input
          )}
        </Card>
      )}
      <AnsweredTeams />
    </div>
  );
}

function PauseStage({ state, me }: { state: LiveState; me: Me | null }) {
  const now = useServerNow();
  const round = useVal<RoundMeta>('live/round');
  const left = pauseRemainingMs(state, now);
  const last = round ? state.q + 1 >= round.count : false;
  return (
    <div className="flex flex-col gap-4">
      <RoundBadge round={round} q={state.q} />
      {round?.reveal === 'end' ? (
        <Card className="text-center text-white/70">Ответ принят. Правильные ответы — в разборе после раунда.</Card>
      ) : state.revealed ? (
        <RevealCard qKey={state.qKey} myTeam={me?.team} />
      ) : (
        <Card className="text-center text-white/70">Ведущий проверяет ответы…</Card>
      )}
      {left !== null && (
        <div className="text-center text-white/60">
          {last ? 'Конец раунда' : 'Следующий вопрос'} через <b className="font-mono text-white">{Math.ceil(left / 1000)}</b>
        </div>
      )}
      <FunFact seed={state.round * 31 + state.q} />
    </div>
  );
}

export function Stage({ state, me }: { state: LiveState; me: Me | null }) {
  const round = useVal<RoundMeta>('live/round');
  let body;
  switch (state.phase) {
    case 'lobby':
      body = (
        <>
          <Card className="text-center">
            <div className="text-2xl font-bold">Ждём начала игры</div>
            <div className="mt-1 text-white/60">Ведущий скоро запустит первый раунд</div>
          </Card>
          <Leaderboard title="Команды" />
        </>
      );
      break;
    case 'intro':
      body = (
        <Card className="animate-reveal-pop flex flex-col gap-3 text-center">
          <div className="text-sm uppercase tracking-wider text-violet-300">{round ? TYPE_LABEL[round.type] : ''}</div>
          <div className="text-3xl font-bold">{round?.title}</div>
          <div className="whitespace-pre-line text-left text-white/80">{round?.description}</div>
          {round && (
            <div className="text-sm text-white/50">
              Вопросов: {round.count}
              {!round.scored && ' · без очков'}
            </div>
          )}
          <div className="text-white/50">Ведущий скоро начнёт</div>
        </Card>
      );
      break;
    case 'question':
      body = <QuestionStage state={state} me={me} />;
      break;
    case 'pause':
      body = <PauseStage state={state} me={me} />;
      break;
    case 'review':
      body = (
        <>
          <div className="text-sm text-white/60">
            <span className="font-semibold text-violet-300">Разбор: {round?.title}</span> · вопрос {state.q + 1} из {round?.count}
          </div>
          <RevealCard qKey={state.qKey} myTeam={me?.team} />
        </>
      );
      break;
    case 'roundEnd':
      body = (
        <>
          <Card className="text-center text-2xl font-bold">Раунд «{round?.title}» завершён</Card>
          <Leaderboard />
        </>
      );
      break;
    case 'final':
      body = (
        <>
          <Card className="text-center">
            <div className="text-5xl">🏆</div>
            <div className="mt-2 text-3xl font-bold">Игра окончена!</div>
            <div className="text-white/60">Спасибо, что играли</div>
          </Card>
          <Leaderboard title="Итоги" big />
        </>
      );
      break;
  }

  return (
    <>
      {body}
      {state.showBoard && state.phase !== 'roundEnd' && state.phase !== 'final' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl">
            <Leaderboard />
          </div>
        </div>
      )}
      {state.paused && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/70 backdrop-blur-sm">
          <Pause className="h-16 w-16" />
          <div className="text-3xl font-bold">Пауза</div>
          <div className="text-white/60">Ведущий скоро продолжит</div>
        </div>
      )}
    </>
  );
}
