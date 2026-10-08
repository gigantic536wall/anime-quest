import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { onValue, ref } from 'firebase/database';
import { useEffect, useState } from 'react';
import { auth, db, dbRef } from './firebase';
import { normalizeState } from './lib/state';
import type { LiveState, Result, Team } from './types';

/** Live value under /v4/<path>. undefined — still loading, null — empty. */
export function useVal<T>(p: string | null): T | null | undefined {
  const [val, setVal] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (!p) {
      setVal(null);
      return;
    }
    setVal(undefined);
    return onValue(
      dbRef(p),
      (snap) => setVal(snap.exists() ? (snap.val() as T) : null),
      () => setVal(null),
    );
  }, [p]);
  return val;
}

let serverOffset = 0;
let offsetSubscribed = false;
function subscribeOffset() {
  if (offsetSubscribed || !db) return;
  offsetSubscribed = true;
  onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
    serverOffset = Number(snap.val()) || 0;
  });
}

export function serverNow(): number {
  return Date.now() + serverOffset;
}

/** Server-synchronized clock that re-renders every tick. */
export function useServerNow(tickMs = 250): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    subscribeOffset();
    const id = setInterval(() => setNow(serverNow()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now;
}

/** Current Firebase user; signs in anonymously when `anonymous` is set and nobody is signed in. */
export function useAuthUser(anonymous: boolean): { user: User | null; ready: boolean; error: string | null } {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    subscribeOffset();
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setReady(true);
      if (!u && anonymous) {
        signInAnonymously(auth).catch((e) => setError(String(e?.message ?? e)));
      }
    });
  }, [anonymous]);
  return { user, ready, error };
}

export function sortedTeams(teams: Record<string, Team> | null | undefined): [string, Team][] {
  return Object.entries(teams ?? {}).sort((a, b) => a[1].order - b[1].order);
}

/** Team totals: sum of published results plus manual adjustments. */
export function computeScores(
  teamIds: string[],
  results: Record<string, Record<string, Result>> | null | undefined,
  adjust: Record<string, Record<string, number>> | null | undefined,
  exceptQKey?: string,
): Record<string, number> {
  const scores: Record<string, number> = Object.fromEntries(teamIds.map((t) => [t, 0]));
  for (const [qKey, byTeam] of Object.entries(results ?? {})) {
    if (qKey === exceptQKey) continue;
    for (const [t, r] of Object.entries(byTeam ?? {})) if (t in scores) scores[t] += r.points ?? 0;
  }
  for (const [t, list] of Object.entries(adjust ?? {})) {
    if (t in scores) for (const v of Object.values(list ?? {})) scores[t] += Number(v) || 0;
  }
  return scores;
}

export function useScores(teamIds: string[]): Record<string, number> {
  const results = useVal<Record<string, Record<string, Result>>>('results');
  const adjust = useVal<Record<string, Record<string, number>>>('adjust');
  return computeScores(teamIds, results, adjust);
}

/** Live game state with every field present. */
export function useLiveState(): LiveState | null | undefined {
  const raw = useVal<Partial<LiveState>>('live/state');
  return raw === undefined ? undefined : normalizeState(raw);
}
