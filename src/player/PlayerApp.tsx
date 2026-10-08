import { set } from 'firebase/database';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { dbRef, path } from '../firebase';
import { sortedTeams, useAuthUser, useLiveState, useScores, useVal } from '../hooks';
import type { Player, Team } from '../types';
import { Chat } from '../ui/Chat';
import { Button, Card, Centered, Screen, Spinner, TeamDot } from '../ui/common';
import { Stage } from './Stage';

const NAME_STORAGE = 'aq4_name';

function savedName(): string {
  try {
    return localStorage.getItem(NAME_STORAGE) ?? '';
  } catch {
    return '';
  }
}

function JoinScreen({ uid, current, canChange, onDone }: { uid: string; current: Player | null; canChange: boolean; onDone: () => void }) {
  const teams = useVal<Record<string, Team>>('teams');
  const players = useVal<Record<string, Player>>('players');
  const [name, setName] = useState(current?.name ?? savedName());
  const [team, setTeam] = useState<string | null>(current?.team ?? null);
  const [error, setError] = useState<string | null>(null);
  const list = sortedTeams(teams);
  const n = name.trim();

  async function join() {
    if (!n || !team) return;
    setError(null);
    try {
      await set(dbRef(`${path.players}/${uid}`), { name: n.slice(0, 24), team });
      onDone();
      try {
        localStorage.setItem(NAME_STORAGE, n);
      } catch {
        // Not critical.
      }
    } catch {
      setError(canChange ? 'Не получилось войти. Попробуйте ещё раз.' : 'Сменить команду можно только до начала игры.');
    }
  }

  return (
    <Centered>
      <Card className="flex w-full max-w-md flex-col gap-4">
        <div className="text-center">
          <div className="text-4xl">⛩️</div>
          <h1 className="text-3xl font-bold">Аниме Квест 4</h1>
          <p className="text-white/60">Введите имя и выберите команду</p>
        </div>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Ваше имя" className="answer-input" />
        {list.length === 0 ? (
          <p className="text-center text-white/60">Ведущий ещё не создал команды…</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {list.map(([id, t]) => {
              const count = Object.values(players ?? {}).filter((p) => p.team === id).length;
              return (
                <button
                  key={id}
                  onClick={() => setTeam(id)}
                  className={`team-btn flex flex-col items-start gap-1 rounded-2xl px-4 py-3 text-left ${team === id ? 'ring-2 ring-white' : ''}`}
                  style={{ background: `${t.color}${team === id ? '66' : '26'}` }}
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <TeamDot color={t.color} />
                    {t.name}
                  </span>
                  <span className="text-xs text-white/60">игроков: {count}</span>
                </button>
              );
            })}
          </div>
        )}
        <Button disabled={!n || !team} onClick={join}>
          {current ? 'Сохранить' : 'Войти в игру'}
        </Button>
        {error && <p className="text-center text-sm text-rose-300">{error}</p>}
      </Card>
    </Centered>
  );
}

export function PlayerApp() {
  const { user, error } = useAuthUser(true);
  if (error) return <Centered>Не удалось подключиться: {error}</Centered>;
  // Reads need a signed-in user, so subscriptions start only after sign-in.
  if (!user) return <Spinner />;
  return <PlayerGame uid={user.uid} />;
}

function PlayerGame({ uid }: { uid: string }) {
  const banned = useVal<boolean>(`banned/${uid}`);
  const me = useVal<Player>(`players/${uid}`);
  const state = useLiveState();
  const teams = useVal<Record<string, Team>>('teams');
  const scores = useScores(Object.keys(teams ?? {}));
  const [editing, setEditing] = useState(false);

  if (me === undefined || state === undefined) return <Spinner />;
  if (banned) return <Centered>Ведущий убрал вас из игры.</Centered>;

  const lobby = !state || state.phase === 'lobby';
  const team = me && teams?.[me.team];
  if (!me || !team || (editing && lobby)) {
    return <JoinScreen uid={uid} current={me} canChange={lobby} onDone={() => setEditing(false)} />;
  }

  const meInfo = { uid, name: me.name, team: me.team };
  return (
    <Screen>
      <header className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-2">
        <TeamDot color={team.color} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{team.name}</div>
          <div className="truncate text-xs text-white/50">{me.name}</div>
        </div>
        <span className="font-mono text-2xl font-bold">{scores[me.team] ?? 0}</span>
        {lobby && (
          <button onClick={() => setEditing(true)} className="rounded-xl p-2 hover:bg-white/10" aria-label="Сменить имя или команду">
            <LogOut className="h-5 w-5" />
          </button>
        )}
      </header>
      {state ? <Stage state={state} me={meInfo} /> : <Card className="text-center">Ждём ведущего…</Card>}
      <Chat uid={uid} name={me.name} team={me.team} teamName={team.name} />
    </Screen>
  );
}

/** Big screen for a TV or a stream: no answers, no chat. Open with #screen. */
export function SpectatorApp() {
  const { user, error } = useAuthUser(true);
  if (error) return <Centered>Не удалось подключиться: {error}</Centered>;
  if (!user) return <Spinner />;
  return <Spectator />;
}

function Spectator() {
  const state = useLiveState();
  if (state === undefined) return <Spinner />;
  return <Screen>{state ? <Stage state={state} me={null} /> : <Card className="text-center">Ждём ведущего…</Card>}</Screen>;
}
