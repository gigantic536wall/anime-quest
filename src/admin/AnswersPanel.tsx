import { Check, RotateCcw, X } from 'lucide-react';
import { qKeyOf } from '../firebase';
import { sortedTeams, useVal } from '../hooks';
import { displayValue, isJudgedType } from '../lib/scoring';
import { matchesAnswer } from '../lib/text';
import type { Answer, Judge, LiveState, Pack, Result, Team } from '../types';
import { Card, TeamDot } from '../ui/common';
import { setJudge } from './engine';

/** All answers of the current round with verdict buttons for the types the admin judges. */
export function AnswersPanel({ pack, state }: { pack: Pack; state: LiveState }) {
  const round = pack.rounds[state.round];
  const answers = useVal<Record<string, Record<string, Answer>>>('answers');
  const judges = useVal<Record<string, Record<string, Judge>>>('judge');
  const results = useVal<Record<string, Record<string, Result>>>('results');
  const shuffles = useVal<Record<string, number[]>>('secret/shuffle');
  const bets = useVal<Record<string, Record<string, { value: number }>>>('bets');
  const teams = sortedTeams(useVal<Record<string, Team>>('teams'));
  if (!round) return null;

  const judged = isJudgedType(round.type);
  const upTo = state.phase === 'roundEnd' || state.phase === 'review' ? round.questions.length - 1 : state.q;
  const indexes = Array.from({ length: upTo + 1 }, (_, i) => upTo - i);

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold">Ответы раунда</h2>
        <p className="text-sm text-white/50">
          {judged
            ? 'Совпавшие с ответом или списком accept засчитываются сами. Остальные отметьте ✓ или ✗ — до показа ответа или до разбора.'
            : 'Этот тип проверяется автоматически.'}
        </p>
      </div>
      {indexes.map((qi) => {
        const q = round.questions[qi];
        const qKey = qKeyOf(state.round, qi);
        const byTeam = answers?.[qKey] ?? {};
        const shown = shuffles?.[qKey] && q.items ? shuffles[qKey].map((i) => q.items![i]) : undefined;
        const published = results?.[qKey];
        return (
          <div key={qKey} className={`rounded-2xl p-3 ${qi === state.q && state.phase !== 'roundEnd' ? 'bg-violet-500/10 ring-1 ring-violet-400/40' : 'bg-white/5'}`}>
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <b>Вопрос {qi + 1}</b>
              <span className="text-sm text-emerald-300">{q.answer}</span>
              {published && <span className="text-xs text-white/40">опубликован</span>}
            </div>
            <div className="flex flex-col gap-1.5">
              {teams.map(([team, t]) => {
                const a = byTeam[team];
                const j = judges?.[qKey]?.[team];
                const auto = a && judged ? matchesAnswer(a.value, [q.answer, ...(q.accept ?? [])]) : false;
                const verdict = j?.correct ?? (auto ? true : null);
                const bet = bets?.[qKey]?.[team]?.value;
                return (
                  <div key={team} className="flex items-center gap-2 text-sm">
                    <TeamDot color={t.color} />
                    <span className="w-24 shrink-0 truncate text-white/70">{t.name}</span>
                    <span className="min-w-0 flex-1 break-words">
                      {a ? displayValue(round.type, a.value, q.options, shown) : <span className="text-white/30">—</span>}
                      {bet !== undefined && <span className="ml-2 text-amber-300">ставка {bet}</span>}
                    </span>
                    {published?.[team] && <span className="font-mono text-white/60">{published[team].points > 0 ? '+' : ''}{published[team].points}</span>}
                    {judged && a && (
                      <span className="flex shrink-0 gap-1">
                        <button
                          onClick={() => setJudge(pack, qKey, team, { correct: true })}
                          className={`rounded-lg p-1.5 ${verdict === true ? 'bg-emerald-600' : 'bg-white/10 hover:bg-white/20'}`}
                          aria-label="Верно"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setJudge(pack, qKey, team, { correct: false })}
                          className={`rounded-lg p-1.5 ${verdict === false ? 'bg-rose-600' : 'bg-white/10 hover:bg-white/20'}`}
                          aria-label="Неверно"
                        >
                          <X className="h-4 w-4" />
                        </button>
                        {j && (
                          <button onClick={() => setJudge(pack, qKey, team, null)} className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20" aria-label="Сбросить">
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                      </span>
                    )}
                    {judged && a && verdict === null && <span className="text-xs text-amber-300">проверить</span>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
