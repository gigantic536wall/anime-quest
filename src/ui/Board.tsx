import { Crown } from 'lucide-react';
import { sortedTeams, useScores, useVal } from '../hooks';
import type { Player, Result, Reveal, Team } from '../types';
import { Card, Media, TeamDot } from './common';

export function Leaderboard({ title = 'Таблица лидеров', big = false }: { title?: string; big?: boolean }) {
  const teams = useVal<Record<string, Team>>('teams');
  const players = useVal<Record<string, Player>>('players');
  const list = sortedTeams(teams);
  const scores = useScores(list.map(([id]) => id));
  const ranked = [...list].sort((a, b) => scores[b[0]] - scores[a[0]]);
  const top = ranked.length ? scores[ranked[0][0]] : 0;
  return (
    <Card>
      <h2 className={`mb-4 font-bold ${big ? 'text-3xl' : 'text-xl'}`}>{title}</h2>
      <div className="flex flex-col gap-2">
        {ranked.map(([id, team], i) => {
          const members = Object.values(players ?? {}).filter((p) => p.team === id).map((p) => p.name);
          return (
            <div key={id} className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3">
              <span className="w-6 text-center font-bold text-white/50">{i + 1}</span>
              <TeamDot color={team.color} />
              <div className="min-w-0 flex-1">
                <div className={`flex items-center gap-2 font-semibold ${big ? 'text-2xl' : 'text-lg'}`}>
                  {team.name}
                  {scores[id] === top && top > 0 && <Crown className="h-5 w-5 text-amber-300" />}
                </div>
                {members.length > 0 && <div className="truncate text-sm text-white/50">{members.join(', ')}</div>}
              </div>
              <span className={`font-mono font-bold tabular-nums ${big ? 'text-3xl' : 'text-2xl'}`}>{scores[id]}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function pointsLabel(p: number): string {
  return p > 0 ? `+${p}` : String(p);
}

/** Correct answer plus every team's answer and points for one question. */
export function RevealCard({ qKey, myTeam }: { qKey: string; myTeam?: string | null }) {
  const reveal = useVal<Reveal>(`reveals/${qKey}`);
  const results = useVal<Record<string, Result>>(`results/${qKey}`);
  const teams = useVal<Record<string, Team>>('teams');
  if (!reveal) return <Card className="text-center text-white/60">Ведущий проверяет ответы…</Card>;

  return (
    <Card className="animate-reveal-pop flex flex-col gap-4">
      {reveal.topic && <div className="text-sm uppercase tracking-wider text-white/50">{reveal.topic}</div>}
      {reveal.emoji && <div className="text-center text-5xl">{reveal.emoji}</div>}
      {reveal.prompt && <div className="whitespace-pre-line text-lg text-white/80">{reveal.prompt}</div>}
      <Media image={reveal.image} />
      {reveal.type === 'choice' && reveal.options ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {reveal.options.map((o, i) => (
            <div
              key={i}
              className={`rounded-2xl px-4 py-3 ${i === reveal.correct ? 'bg-emerald-500/30 ring-2 ring-emerald-400' : 'bg-white/5 text-white/50'}`}
            >
              {o}
            </div>
          ))}
        </div>
      ) : reveal.type === 'order' && reveal.items ? (
        <ol className="flex flex-col gap-2">
          {reveal.items.map((it, i) => (
            <li key={i} className="rounded-2xl bg-emerald-500/20 px-4 py-2">
              <b className="mr-2">{i + 1}.</b>
              {it}
            </li>
          ))}
        </ol>
      ) : (
        <div className="rounded-2xl bg-emerald-500/20 px-4 py-3 text-center text-2xl font-bold text-emerald-200">{reveal.answer}</div>
      )}
      {reveal.explain && <div className="rounded-2xl bg-white/5 px-4 py-3 text-white/80">💡 {reveal.explain}</div>}

      {results && (
        <div className="flex flex-col gap-2">
          {sortedTeams(teams).map(([id, team]) => {
            const r = results[id];
            if (!r) return null;
            const tone = r.points > 0 ? 'text-emerald-300' : r.points < 0 ? 'text-rose-300' : 'text-white/50';
            return (
              <div key={id} className={`flex items-center gap-3 rounded-2xl px-4 py-2 ${id === myTeam ? 'bg-violet-500/20' : 'bg-white/5'}`}>
                <TeamDot color={team.color} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{team.name}</div>
                  <div className="truncate text-sm text-white/60">
                    {r.value ?? 'нет ответа'}
                    {r.note ? ` · ${r.note}` : ''}
                  </div>
                </div>
                <span className={`font-mono text-xl font-bold ${tone}`}>{pointsLabel(r.points)}</span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function FunFact({ seed }: { seed: number }) {
  const facts = useVal<string[]>('funFacts');
  if (!facts?.length) return null;
  const fact = facts[Math.abs(seed) % facts.length];
  return (
    <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white/70">
      <span className="mr-2 font-semibold text-violet-300">А вы знали?</span>
      {fact}
    </div>
  );
}
