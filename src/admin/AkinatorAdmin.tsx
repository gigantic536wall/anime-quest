import { useEffect, useRef, useState } from 'react';
import { useVal } from '../hooks';
import { AKINATOR_REPLIES, type AkinatorQuestion, type LiveState, type Pack, type Team } from '../types';
import { Button, Card, TeamDot } from '../ui/common';
import { answerAkinator } from './engine';
import { askGemini, geminiSettings } from './gemini';

/** Admin answers teams' yes/no questions by hand, or lets Gemini answer from this browser. */
export function AkinatorAdmin({ pack, state, teamIds }: { pack: Pack; state: LiveState; teamIds: string[] }) {
  const qKey = state.qKey;
  const title = pack.rounds[state.round].questions[state.q].answer;
  const asked = useVal<Record<string, Record<string, AkinatorQuestion>>>(`akq/${qKey}`);
  const replies = useVal<Record<string, Record<string, string>>>(`aka/${qKey}`);
  const teams = useVal<Record<string, Team>>('teams');
  const [auto, setAuto] = useState(() => !!geminiSettings.getKey());
  const [key, setKey] = useState(geminiSettings.getKey);
  const [models, setModels] = useState(() => geminiSettings.getModels().join(', '));
  const [aiError, setAiError] = useState<string | null>(null);
  const pending = useRef(new Set<string>());

  useEffect(() => {
    if (!auto || !key || !asked) return;
    for (const [team, list] of Object.entries(asked)) {
      for (const [qid, q] of Object.entries(list ?? {})) {
        const id = `${qKey}/${team}/${qid}`;
        if (replies?.[team]?.[qid] || pending.current.has(id)) continue;
        pending.current.add(id);
        askGemini(title, q.text)
          .then((reply) => answerAkinator(qKey, team, qid, reply))
          .then(() => setAiError(null))
          .catch((e) => {
            setAiError(`Gemini: ${String(e?.message ?? e).slice(0, 160)} — ответьте вручную`);
            pending.current.delete(id);
          });
      }
    }
  }, [asked, replies, auto, key, qKey, title]);

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Акинатор: «{title}»</h2>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} disabled={!key} />
          Отвечает Gemini
        </label>
      </div>
      <details className="rounded-2xl bg-white/5 p-3 text-sm">
        <summary className="cursor-pointer text-white/70">Ключ Gemini {key ? '(задан)' : '(не задан — отвечаете вы)'}</summary>
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-white/50">Ключ хранится только в этом браузере и уходит напрямую в Google. В базу и в репозиторий он не попадает.</p>
          <input value={key} onChange={(e) => setKey(e.target.value)} type="password" placeholder="API-ключ Gemini" className="rounded-xl px-3 py-2" />
          <input value={models} onChange={(e) => setModels(e.target.value)} placeholder="Модели через запятую" className="rounded-xl px-3 py-2" />
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                geminiSettings.setKey(key);
                geminiSettings.setModels(models);
                setKey(geminiSettings.getKey());
              }}
            >
              Сохранить
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                geminiSettings.setKey('');
                setKey('');
                setAuto(false);
              }}
            >
              Удалить ключ
            </Button>
          </div>
        </div>
      </details>
      {aiError && <p className="text-sm text-rose-300">{aiError}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {teamIds.map((team) => {
          const t = teams?.[team];
          const list = Object.entries(asked?.[team] ?? {}).sort((a, b) => a[1].at - b[1].at);
          return (
            <div key={team} className="rounded-2xl bg-white/5 p-3">
              <div className="mb-2 flex items-center gap-2 font-semibold">
                {t && <TeamDot color={t.color} />} {t?.name ?? team} <span className="text-sm text-white/40">вопросов: {list.length}</span>
              </div>
              {list.length === 0 && <div className="text-sm text-white/30">пока не спрашивали</div>}
              {list.map(([qid, q]) => {
                const reply = replies?.[team]?.[qid];
                return (
                  <div key={qid} className="mb-2 rounded-xl bg-black/20 p-2 text-sm">
                    <div className="mb-1 break-words">{q.text}</div>
                    <div className="flex flex-wrap gap-1">
                      {AKINATOR_REPLIES.map((r) => (
                        <button
                          key={r}
                          onClick={() => answerAkinator(qKey, team, qid, r)}
                          className={`rounded-lg px-2 py-1 text-xs font-semibold ${reply === r ? 'bg-violet-600' : 'bg-white/10 hover:bg-white/20'}`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
