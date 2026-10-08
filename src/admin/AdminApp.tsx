import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { get, ref } from 'firebase/database';
import { useEffect, useRef, useState } from 'react';
import { auth, db } from '../firebase';
import { serverNow, sortedTeams, useAuthUser, useLiveState, useVal } from '../hooks';
import type { Answer, LiveState, Pack, PublicClue, Team } from '../types';
import { Button, Card, Centered, Spinner } from '../ui/common';
import { AkinatorAdmin } from './AkinatorAdmin';
import { AnswersPanel } from './AnswersPanel';
import { Controls } from './Controls';
import { advance, CLOSE_GRACE_MS, closeQuestion, publishDueClues, syncAnswered } from './engine';
import { PackPanel, PlayersPanel, ResetPanel, ScoresPanel, TeamsPanel } from './SetupPanels';

function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Centered>
      <Card className="w-full max-w-sm">
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await signInWithEmailAndPassword(auth, email.trim(), password);
            } catch {
              setError('Неверная почта или пароль');
            }
            setBusy(false);
          }}
        >
          <h1 className="text-2xl font-bold">Вход ведущего</h1>
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Почта" className="rounded-2xl px-4 py-3" autoComplete="username" />
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            placeholder="Пароль"
            className="rounded-2xl px-4 py-3"
            autoComplete="current-password"
          />
          <Button disabled={busy || !email || !password}>Войти</Button>
          {error && <p className="text-sm text-rose-300">{error}</p>}
          <p className="text-xs text-white/40">Аккаунт ведущего создаётся в консоли Firebase (см. README).</p>
        </form>
      </Card>
    </Centered>
  );
}

export function AdminApp() {
  const { user, ready } = useAuthUser(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    setIsAdmin(null);
    if (!user || user.isAnonymous) return;
    get(ref(db, `admins/${user.uid}`))
      .then((snap) => setIsAdmin(snap.val() === true))
      .catch(() => setIsAdmin(false));
  }, [user]);

  if (!ready) return <Spinner />;
  if (!user || user.isAnonymous) return <LoginForm />;
  if (isAdmin === null) return <Spinner label="Проверяю права…" />;
  if (!isAdmin) {
    return (
      <Centered>
        <Card className="flex max-w-lg flex-col gap-3">
          <h1 className="text-xl font-bold">Нет прав ведущего</h1>
          <p className="text-white/70">
            Добавьте в базу запись <code className="rounded bg-white/10 px-1">admins/{user.uid}</code> со значением{' '}
            <code className="rounded bg-white/10 px-1">true</code> (README, шаг 4) и обновите страницу.
          </p>
          <Button variant="ghost" onClick={() => signOut(auth)}>
            Выйти
          </Button>
        </Card>
      </Centered>
    );
  }
  return <AdminConsole />;
}

/** Runs timers on the admin side: clues, closing questions, auto-advance after pauses. */
function useDriver(pack: Pack | null | undefined, state: LiveState | null | undefined, cluesPublished: number) {
  const latest = useRef({ pack, state, cluesPublished });
  latest.current = { pack, state, cluesPublished };
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    const run = (key: string, job: () => Promise<void>) => {
      if (inFlight.current.has(key)) return;
      inFlight.current.add(key);
      job()
        .catch((e) => console.error(key, e))
        .finally(() => setTimeout(() => inFlight.current.delete(key), 1500));
    };
    const id = setInterval(() => {
      const { pack: p, state: s, cluesPublished: published } = latest.current;
      if (!p || !s || s.paused) return;
      const now = serverNow();
      if (s.phase === 'question') {
        if (p.rounds[s.round]?.type === 'clues') run(`clues:${s.qKey}:${published}`, () => publishDueClues(p, s, published, now));
        if (now - s.startedAt >= s.duration + CLOSE_GRACE_MS) run(`close:${s.qKey}:${s.stage}`, () => closeQuestion(p, s));
      } else if (s.phase === 'pause' && s.pauseEndsAt !== null && now >= s.pauseEndsAt) {
        run(`advance:${s.qKey}`, () => advance(p, s));
      }
    }, 250);
    return () => clearInterval(id);
  }, []);
}

function AdminConsole() {
  const state = useLiveState();
  const pack = useVal<Pack>('secret/pack');
  const teams = useVal<Record<string, Team>>('teams');
  const qKey = state?.phase === 'question' || state?.phase === 'pause' ? state.qKey : null;
  const clues = useVal<Record<string, PublicClue>>(qKey ? `clues/${qKey}` : null);
  const currentAnswers = useVal<Record<string, Answer>>(qKey ? `answers/${qKey}` : null);
  const currentBets = useVal<Record<string, unknown>>(qKey ? `bets/${qKey}` : null);

  useDriver(pack, state, Object.keys(clues ?? {}).length);

  // Players see only "team answered ✓", not the answers of other teams.
  const answeredKey = state?.stage === 'bet' ? Object.keys(currentBets ?? {}).sort().join(',') : Object.keys(currentAnswers ?? {}).sort().join(',');
  useEffect(() => {
    if (state?.phase !== 'question') return;
    void syncAnswered(answeredKey ? answeredKey.split(',') : []);
  }, [answeredKey, state?.phase, state?.qKey, state?.stage]);

  if (state === undefined || pack === undefined) return <Spinner />;
  const round = pack && state ? pack.rounds[state.round] : null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Пульт ведущего</h1>
        <span className="text-white/50">{pack?.title ?? 'пакет не загружен'}</span>
        <div className="ml-auto flex gap-2">
          <a href="#screen" target="_blank" rel="noreferrer" className="rounded-2xl bg-white/5 px-4 py-2.5 text-sm hover:bg-white/10">
            Экран для зрителей ↗
          </a>
          <Button variant="ghost" onClick={() => signOut(auth)}>
            Выйти
          </Button>
        </div>
      </header>

      {!pack ? (
        <PackPanel pack={null} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="flex flex-col gap-4">
            <Controls pack={pack} state={state} />
            {state && round?.type === 'akinator' && state.phase === 'question' && (
              <AkinatorAdmin pack={pack} state={state} teamIds={sortedTeams(teams).map(([id]) => id)} />
            )}
            {state && state.phase !== 'lobby' && state.phase !== 'final' && <AnswersPanel pack={pack} state={state} />}
          </div>
          <div className="flex flex-col gap-4">
            <ScoresPanel />
            <TeamsPanel />
            <PlayersPanel />
            <PackPanel pack={pack} />
            <ResetPanel />
          </div>
        </div>
      )}
    </div>
  );
}
