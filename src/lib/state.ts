import type { LiveState } from '../types';

/** Firebase drops null fields, so a stored state may lack some of them. */
export function normalizeState(raw: Partial<LiveState> | null | undefined): LiveState | null {
  if (!raw) return null;
  return {
    phase: raw.phase ?? 'lobby',
    round: raw.round ?? 0,
    q: raw.q ?? 0,
    qKey: raw.qKey ?? '',
    stage: raw.stage ?? null,
    startedAt: raw.startedAt ?? 0,
    duration: raw.duration ?? 0,
    paused: raw.paused ?? false,
    pausedElapsed: raw.pausedElapsed ?? 0,
    revealed: raw.revealed ?? false,
    pauseEndsAt: raw.pauseEndsAt ?? null,
    showBoard: raw.showBoard ?? false,
  };
}
