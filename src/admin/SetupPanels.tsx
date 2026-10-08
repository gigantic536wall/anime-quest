import { Ban, Minus, Plus, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { sortedTeams, useScores, useVal } from '../hooks';
import { validatePack } from '../lib/validatePack';
import type { Pack, Player, Team } from '../types';
import { Button, Card, TeamDot } from '../ui/common';
import { adjustScore, kickPlayer, loadPack, resetGame, setupTeams, unbanAll } from './engine';

export function PackPanel({ pack }: { pack: Pack | null }) {
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  async function onFile(file: File) {
    setErrors([]);
    setStatus(null);
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch (e) {
      setErrors([`Это не JSON: ${(e as Error).message}`]);
      return;
    }
    const { pack: valid, errors: problems } = validatePack(raw);
    if (!valid) {
      setErrors(problems);
      return;
    }
    await loadPack(valid);
    const total = valid.rounds.reduce((s, r) => s + r.questions.length, 0);
    setStatus(`Загружено: ${valid.rounds.length} раундов, ${total} вопросов`);
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Пакет вопросов</h2>
      {pack ? (
        <p className="text-sm text-white/70">
          «{pack.title}»: {pack.rounds.length} раундов. Ответы хранятся в закрытой части базы — игроки их не видят.
        </p>
      ) : (
        <p className="text-sm text-white/70">Загрузите файл пакета (например, packs/anime-quest-4.json). Он хранится в закрытой части базы.</p>
      )}
      <label className="cursor-pointer rounded-2xl border border-dashed border-white/20 px-4 py-3 text-center text-sm hover:bg-white/5">
        {pack ? 'Заменить пакет…' : 'Выбрать файл пакета…'}
        <input
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
            e.target.value = '';
          }}
        />
      </label>
      {status && <p className="text-sm text-emerald-300">{status}</p>}
      {errors.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-rose-300">
          {errors.slice(0, 15).map((e, i) => (
            <li key={i}>{e}</li>
          ))}
          {errors.length > 15 && <li>…и ещё {errors.length - 15}</li>}
        </ul>
      )}
    </Card>
  );
}

export function TeamsPanel() {
  const teams = useVal<Record<string, Team>>('teams');
  const list = sortedTeams(teams);
  const [names, setNames] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (teams !== undefined) setNames(list.length ? list.map(([, t]) => t.name) : ['Команда 1', 'Команда 2', 'Команда 3', 'Команда 4']);
    // Re-sync only when the stored list changes.
  }, [JSON.stringify(list.map(([, t]) => t.name))]);

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Команды</h2>
      {names.map((n, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            value={n}
            maxLength={30}
            onChange={(e) => {
              setSaved(false);
              setNames(names.map((x, j) => (j === i ? e.target.value : x)));
            }}
            className="min-w-0 flex-1 rounded-xl px-3 py-2"
          />
          <button
            onClick={() => setNames(names.filter((_, j) => j !== i))}
            disabled={names.length <= 2}
            className="rounded-xl bg-white/5 p-2 hover:bg-white/10 disabled:opacity-30"
            aria-label="Убрать команду"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex gap-2">
        <Button variant="ghost" disabled={names.length >= 8} onClick={() => setNames([...names, `Команда ${names.length + 1}`])}>
          <Plus className="inline h-4 w-4" />
        </Button>
        <Button
          className="flex-1"
          onClick={async () => {
            await setupTeams(names);
            setSaved(true);
          }}
        >
          Сохранить команды
        </Button>
      </div>
      {saved && <p className="text-sm text-emerald-300">Сохранено</p>}
      <p className="text-xs text-white/40">Ответ команды — первый отправленный любым её игроком. Удалённая команда пропадает у её игроков.</p>
    </Card>
  );
}

export function PlayersPanel() {
  const players = useVal<Record<string, Player>>('players');
  const teams = useVal<Record<string, Team>>('teams');
  const entries = Object.entries(players ?? {}).sort((a, b) => a[1].team.localeCompare(b[1].team));
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center">
        <h2 className="text-lg font-bold">Игроки ({entries.length})</h2>
        <button onClick={() => unbanAll()} className="ml-auto text-xs text-white/40 hover:text-white">
          снять все баны
        </button>
      </div>
      {entries.length === 0 && <p className="text-sm text-white/40">Пока никого</p>}
      {entries.map(([uid, p]) => {
        const t = teams?.[p.team];
        return (
          <div key={uid} className="flex items-center gap-2 text-sm">
            {t && <TeamDot color={t.color} />}
            <span className="min-w-0 flex-1 truncate">
              {p.name} <span className="text-white/40">· {t?.name ?? 'нет команды'}</span>
            </span>
            <button onClick={() => kickPlayer(uid, false)} className="rounded-lg p-1.5 hover:bg-white/10" title="Убрать (сможет зайти снова)">
              <UserX className="h-4 w-4" />
            </button>
            <button onClick={() => kickPlayer(uid, true)} className="rounded-lg p-1.5 text-rose-300 hover:bg-white/10" title="Забанить">
              <Ban className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </Card>
  );
}

export function ScoresPanel() {
  const teams = sortedTeams(useVal<Record<string, Team>>('teams'));
  const scores = useScores(teams.map(([id]) => id));
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">Очки</h2>
      {teams.map(([id, t]) => (
        <div key={id} className="flex items-center gap-2">
          <TeamDot color={t.color} />
          <span className="min-w-0 flex-1 truncate">{t.name}</span>
          <button onClick={() => adjustScore(id, -1)} className="rounded-lg bg-white/5 p-1.5 hover:bg-white/10" aria-label="Минус балл">
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-10 text-center font-mono text-xl font-bold">{scores[id]}</span>
          <button onClick={() => adjustScore(id, 1)} className="rounded-lg bg-white/5 p-1.5 hover:bg-white/10" aria-label="Плюс балл">
            <Plus className="h-4 w-4" />
          </button>
        </div>
      ))}
    </Card>
  );
}

export function ResetPanel() {
  const [confirm, setConfirm] = useState<'soft' | 'full' | null>(null);
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">Сброс</h2>
      {confirm ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-rose-200">
            {confirm === 'soft' ? 'Стереть ответы, очки и чат? Игроки и команды останутся.' : 'Стереть всё, включая игроков?'}
          </p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              className="flex-1"
              onClick={async () => {
                await resetGame(confirm === 'soft');
                setConfirm(null);
              }}
            >
              Да, стереть
            </Button>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Отмена
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1 text-sm" onClick={() => setConfirm('soft')}>
            Новая игра
          </Button>
          <Button variant="ghost" className="flex-1 text-sm" onClick={() => setConfirm('full')}>
            Сбросить всё
          </Button>
        </div>
      )}
    </Card>
  );
}
