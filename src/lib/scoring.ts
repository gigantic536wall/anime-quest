import type { Answer, Judge, PackQuestion, PackRound, QType, Result } from '../types';
import { matchesAnswer } from './text';

export const DEFAULT_POINTS: Record<QType, number> = {
  text: 2,
  choice: 1,
  number: 2,
  order: 3,
  clues: 4,
  akinator: 5,
  bet: 0,
};
export const DEFAULT_CLUE_POINTS = [4, 3, 2, 1];
export const DEFAULT_AKINATOR_POINTS = [5, 4, 3, 2];
export const DEFAULT_MAX_QUESTIONS = 8;
/** A team with a low score may still bet up to this amount. */
export const MIN_BET_CAP = 3;

export function basePoints(round: PackRound, q: PackQuestion): number {
  return q.points ?? round.points ?? DEFAULT_POINTS[round.type];
}

export function questionTime(round: PackRound, q: PackQuestion): number {
  if (round.type === 'clues' && q.clues?.length) return q.clues.reduce((s, c) => s + c.time, 0);
  return q.time ?? round.time ?? 30;
}

export function betCap(score: number): number {
  return Math.max(Math.floor(score), MIN_BET_CAP);
}

/** Types where the admin's verdict (or the accept list) decides correctness. */
export function isJudgedType(type: QType): boolean {
  return type === 'text' || type === 'clues' || type === 'akinator' || type === 'bet';
}

export interface ScoreContext {
  teams: string[];
  answers: Record<string, Answer | undefined>;
  judge: Record<string, Judge | undefined>;
  /** order: shuffle[i] = correct position of the item displayed at i. */
  shuffle?: number[];
  /** clues: server times when each clue was published. */
  clueTimes?: number[];
  /** akinator: times of every question each team asked. */
  askedTimes?: Record<string, number[]>;
  bets?: Record<string, number | undefined>;
  /** Team scores before this question (for bet caps). */
  scores?: Record<string, number>;
}

function autoCorrect(q: PackQuestion, value: string): boolean | null {
  return matchesAnswer(value, [q.answer, ...(q.accept ?? [])]) ? true : null;
}

export function parseNumber(value: string): number | null {
  const n = Number(value.replace(',', '.').replace(/\s+/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Points for every team for one question. Pure: used by the admin when publishing results. */
export function scoreQuestion(round: PackRound, q: PackQuestion, ctx: ScoreContext): Record<string, Result> {
  const base = basePoints(round, q);
  const penalty = round.penalty ?? 0;
  const scored = round.scored !== false;
  const out: Record<string, Result> = {};

  let closestDiff = Infinity;
  if (round.type === 'number' && (round.numberMode ?? 'closest') === 'closest') {
    for (const t of ctx.teams) {
      const a = ctx.answers[t];
      const n = a ? parseNumber(a.value) : null;
      if (n !== null) closestDiff = Math.min(closestDiff, Math.abs(n - (q.number ?? 0)));
    }
  }

  for (const t of ctx.teams) {
    const a = ctx.answers[t];
    const j = ctx.judge[t];
    let correct: boolean | null = null;
    let points = 0;
    let note: string | undefined;

    switch (round.type) {
      case 'choice': {
        if (a) {
          correct = Number(a.value) === q.correct;
          points = correct ? base : -penalty;
        }
        break;
      }
      case 'number': {
        const n = a ? parseNumber(a.value) : null;
        if (n !== null) {
          const diff = Math.abs(n - (q.number ?? 0));
          if ((round.numberMode ?? 'closest') === 'closest') {
            correct = diff === closestDiff;
            points = correct ? base + (diff === 0 ? 1 : 0) : 0;
            note = diff === 0 ? 'точно в цель' : `разница ${+diff.toFixed(2)}`;
          } else {
            correct = diff <= (q.tolerance ?? 0);
            points = correct ? base : -penalty;
          }
        }
        break;
      }
      case 'order': {
        if (a && ctx.shuffle) {
          const picked = a.value.split(',').map(Number);
          const placed = picked.map((displayIdx) => ctx.shuffle![displayIdx]);
          const right = placed.filter((pos, i) => pos === i).length;
          const total = q.items?.length ?? 0;
          correct = right === total;
          points = correct ? base : right * 2 >= total ? 1 : 0;
          note = `${right} из ${total} на своих местах`;
        }
        break;
      }
      case 'text':
      case 'clues':
      case 'akinator':
      case 'bet': {
        if (a) correct = j?.correct ?? autoCorrect(q, a.value);
        else if (round.type === 'bet' && ctx.bets?.[t] !== undefined) correct = false;

        if (round.type === 'clues' && a) {
          const times = ctx.clueTimes ?? [];
          const shown = Math.max(1, times.filter((at) => at <= a.at).length);
          const table = round.cluePoints ?? DEFAULT_CLUE_POINTS;
          const win = table[Math.min(shown - 1, table.length - 1)];
          points = correct === true ? win : correct === false ? -penalty : 0;
          note = `ответ на подсказке ${shown}`;
        } else if (round.type === 'akinator' && a) {
          const asked = (ctx.askedTimes?.[t] ?? []).filter((at) => at < a.at).length;
          const table = round.akinatorPoints ?? DEFAULT_AKINATOR_POINTS;
          const win = table[Math.min(Math.floor(asked / 2), table.length - 1)];
          points = correct === true ? win : correct === false ? -penalty : 0;
          note = `задано вопросов: ${asked}`;
        } else if (round.type === 'bet') {
          const cap = betCap(ctx.scores?.[t] ?? 0);
          const bet = Math.min(Math.max(Math.floor(ctx.bets?.[t] ?? 0), 0), cap);
          points = correct === true ? bet : correct === false ? -bet : 0;
          note = `ставка ${bet}`;
        } else if (a) {
          points = correct === true ? base : correct === false ? -penalty : 0;
        }
        break;
      }
    }

    if (typeof j?.points === 'number') points = j.points;
    if (!scored) points = 0;
    out[t] = { value: a?.value ?? null, name: a?.name ?? null, points, correct, ...(note ? { note } : {}) };
  }
  return out;
}

/** Answer text for people: choice index → option, order indexes → item list. */
export function displayValue(type: QType, value: string, options?: string[], items?: string[]): string {
  if (type === 'choice' && options) return options[Number(value)] ?? value;
  if (type === 'order' && items) {
    return value
      .split(',')
      .map((i) => items[Number(i)] ?? '?')
      .join(' → ');
  }
  return value;
}
