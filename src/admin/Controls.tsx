import { FastForward, Pause, Play, RotateCcw, SkipForward, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useServerNow } from '../hooks';
import type { LiveState, Pack } from '../types';
import { Button, Card, pauseRemainingMs, remainingMs, TimerBar, TYPE_LABEL } from '../ui/common';
import {
  addTime,
  advance,
  finishGame,
  finishTimerNow,
  openLobby,
  reviewNext,
  reviewPrev,
  revealCurrent,
  setPaused,
  startQuestion,
  startRound,
  toggleBoard,
} from './engine';

const PHASE_LABEL: Record<LiveState['phase'], string> = {
  lobby: 'Лобби',
  intro: 'Вступление к раунду',
  question: 'Идёт вопрос',
  pause: 'Пауза между вопросами',
  review: 'Разбор ответов',
  roundEnd: 'Раунд окончен',
  final: 'Игра окончена',
};

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
    setBusy(false);
  };
  return { busy, error, run };
}

function SecretAnswer({ pack, state }: { pack: Pack; state: LiveState }) {
  const round = pack.rounds[state.round];
  const q = round?.questions[state.q];
  if (!q || (state.phase !== 'question' && state.phase !== 'pause' && state.phase !== 'review')) return null;
  return (
    <div className="rounded-2xl bg-black/30 p-4">
      {q.topic && <div className="text-sm text-white/50">Тема: {q.topic}</div>}
      {q.emoji && <div className="text-3xl">{q.emoji}</div>}
      {q.prompt && <div className="whitespace-pre-line">{q.prompt}</div>}
      {q.clues && (
        <ol className="mt-1 list-decimal pl-5 text-sm text-white/70">
          {q.clues.map((c, i) => (
            <li key={i}>{c.text ?? c.image}</li>
          ))}
        </ol>
      )}
      <div className="mt-2 text-lg font-bold text-emerald-300">Ответ: {q.answer}</div>
      {q.accept?.length ? <div className="text-xs text-white/50">Засчитываются: {q.accept.join(', ')}</div> : null}
    </div>
  );
}

export function Controls({ pack, state }: { pack: Pack; state: LiveState | null }) {
  const now = useServerNow();
  const { busy, error, run } = useAction();
  const [pickRound, setPickRound] = useState(0);
  const [pickQ, setPickQ] = useState(0);

  if (!state) {
    return (
      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Игра не начата</h2>
        <p className="text-white/60">Создайте команды справа, затем откройте лобби — игроки смогут заходить.</p>
        <Button disabled={busy} onClick={run(openLobby)}>
          Открыть лобби
        </Button>
      </Card>
    );
  }

  const round = pack.rounds[state.round];
  const isLastRound = state.round + 1 >= pack.rounds.length;
  const qLeft = remainingMs(state, now);
  const pLeft = pauseRemainingMs(state, now);
  const safeRound = Math.min(pickRound, pack.rounds.length - 1);
  const pickedRound = pack.rounds[safeRound];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-xl bg-violet-600/40 px-3 py-1 text-sm font-semibold">{PHASE_LABEL[state.phase]}</span>
        {state.phase !== 'lobby' && state.phase !== 'final' && round && (
          <span className="text-white/70">
            {round.title} · {TYPE_LABEL[round.type]}
            {(state.phase === 'question' || state.phase === 'pause' || state.phase === 'review') && ` · вопрос ${state.q + 1}/${round.questions.length}`}
            {state.stage === 'bet' && ' · ставки'}
          </span>
        )}
        {state.paused && <span className="rounded-xl bg-amber-500/40 px-3 py-1 text-sm">ПАУЗА</span>}
      </div>

      {state.phase === 'question' && <TimerBar state={state} now={now} />}
      {state.phase === 'pause' && (
        <div className="text-white/70">
          {pLeft !== null ? `Дальше через ${Math.ceil(pLeft / 1000)} с` : round?.reveal !== 'end' && !state.revealed ? 'Проверьте ответы и нажмите «Показать ответ»' : 'Ждёт вас'}
        </div>
      )}

      <SecretAnswer pack={pack} state={state} />

      <div className="flex flex-wrap gap-2">
        {state.phase === 'lobby' && (
          <Button disabled={busy} onClick={run(() => startRound(pack, 0))}>
            <Play className="mr-1 inline h-4 w-4" /> Начать с первого раунда
          </Button>
        )}
        {state.phase === 'intro' && (
          <Button disabled={busy} onClick={run(() => startQuestion(pack, state.round, 0))}>
            <Play className="mr-1 inline h-4 w-4" /> Первый вопрос
          </Button>
        )}
        {state.phase === 'question' && (
          <>
            <Button variant="ghost" disabled={busy} onClick={run(() => addTime(state, 15))}>
              +15 с
            </Button>
            <Button variant="ghost" disabled={busy || qLeft <= 0} onClick={run(() => finishTimerNow(pack, state))}>
              <FastForward className="mr-1 inline h-4 w-4" /> {state.stage === 'bet' ? 'Закончить ставки' : 'Закончить вопрос'}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={run(() => startQuestion(pack, state.round, state.q))}>
              <RotateCcw className="mr-1 inline h-4 w-4" /> Перезапустить вопрос
            </Button>
          </>
        )}
        {state.phase === 'pause' && (
          <>
            {round?.reveal !== 'end' && !state.revealed && (
              <Button variant="success" disabled={busy} onClick={run(() => revealCurrent(pack, state))}>
                Показать ответ
              </Button>
            )}
            <Button disabled={busy} onClick={run(() => advance(pack, state))}>
              <SkipForward className="mr-1 inline h-4 w-4" /> Дальше
            </Button>
          </>
        )}
        {state.phase === 'review' && (
          <>
            <Button variant="ghost" disabled={busy || state.q === 0} onClick={run(() => reviewPrev(pack, state))}>
              ← Назад
            </Button>
            <Button disabled={busy} onClick={run(() => reviewNext(pack, state))}>
              {state.q + 1 >= round.questions.length ? 'Завершить раунд' : 'Следующий ответ →'}
            </Button>
          </>
        )}
        {state.phase === 'roundEnd' &&
          (isLastRound ? (
            <Button disabled={busy} onClick={run(finishGame)}>
              <Trophy className="mr-1 inline h-4 w-4" /> Итоги игры
            </Button>
          ) : (
            <Button disabled={busy} onClick={run(() => startRound(pack, state.round + 1))}>
              <Play className="mr-1 inline h-4 w-4" /> Следующий раунд: {pack.rounds[state.round + 1].title}
            </Button>
          ))}
        {state.phase !== 'lobby' && state.phase !== 'final' && (
          <Button variant="ghost" disabled={busy} onClick={run(() => setPaused(state, !state.paused))}>
            {state.paused ? <Play className="mr-1 inline h-4 w-4" /> : <Pause className="mr-1 inline h-4 w-4" />}
            {state.paused ? 'Продолжить' : 'Пауза'}
          </Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={run(() => toggleBoard(state))}>
          <Trophy className="mr-1 inline h-4 w-4" /> {state.showBoard ? 'Скрыть таблицу' : 'Показать таблицу'}
        </Button>
        {state.phase === 'final' && (
          <Button variant="ghost" disabled={busy} onClick={run(openLobby)}>
            В лобби
          </Button>
        )}
      </div>

      <details className="rounded-2xl bg-white/5 p-3">
        <summary className="cursor-pointer text-sm text-white/70">Перейти к раунду или вопросу</summary>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={safeRound} onChange={(e) => { setPickRound(Number(e.target.value)); setPickQ(0); }} className="rounded-xl px-3 py-2">
            {pack.rounds.map((r, i) => (
              <option key={r.id} value={i} className="bg-slate-900">
                {r.title}
              </option>
            ))}
          </select>
          <Button variant="ghost" disabled={busy} onClick={run(() => startRound(pack, safeRound))}>
            Вступление раунда
          </Button>
          <select value={pickQ} onChange={(e) => setPickQ(Number(e.target.value))} className="rounded-xl px-3 py-2">
            {pickedRound.questions.map((_, i) => (
              <option key={i} value={i} className="bg-slate-900">
                Вопрос {i + 1}
              </option>
            ))}
          </select>
          <Button variant="ghost" disabled={busy} onClick={run(() => startQuestion(pack, safeRound, Math.min(pickQ, pickedRound.questions.length - 1)))}>
            Запустить вопрос
          </Button>
        </div>
        <p className="mt-2 text-xs text-white/40">Перезапуск вопроса стирает уже отправленные на него ответы.</p>
      </details>

      {error && <p className="text-sm text-rose-300">{error}</p>}
    </Card>
  );
}
