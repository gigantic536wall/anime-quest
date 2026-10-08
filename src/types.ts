// ===== Question pack (admin-only file with answers) =====

export type QType = 'text' | 'choice' | 'number' | 'order' | 'clues' | 'akinator' | 'bet';

export interface PackClue {
  text?: string;
  image?: string;
  /** Seconds this clue stays alone on screen before the next one appears. */
  time: number;
}

export interface PackQuestion {
  prompt?: string;
  /** Bet rounds: the topic shown while teams place bets (the prompt is hidden until then). */
  topic?: string;
  emoji?: string;
  image?: string;
  audio?: string;
  video?: string;
  time?: number;
  points?: number;

  /** Correct answer as shown on reveal. */
  answer: string;
  /** Extra spellings accepted automatically (text, clues, akinator, bet). */
  accept?: string[];
  /** Shown after the answer is revealed. */
  explain?: string;

  /** choice */
  options?: string[];
  correct?: number;
  /** number */
  number?: number;
  tolerance?: number;
  /** order: items in the CORRECT order; players see them shuffled. */
  items?: string[];
  /** clues: from the vaguest to the most obvious. */
  clues?: PackClue[];
  /** bet: seconds to place a bet. */
  betTime?: number;
}

export interface PackRound {
  id: string;
  title: string;
  description: string;
  type: QType;
  /** Seconds per question (overridable per question). */
  time?: number;
  /** Seconds of pause between questions. */
  pause?: number;
  points?: number;
  /** Points taken for a wrong answer (positive number). */
  penalty?: number;
  /** 'each' — answer after every question; 'end' — all answers in a review after the round. */
  reveal?: 'each' | 'end';
  /** false — warm-up round, no points. */
  scored?: boolean;
  /** number: 'closest' — the closest teams win; 'exact' — within tolerance. */
  numberMode?: 'closest' | 'exact';
  /** clues: points by the clue index at the moment of answering. */
  cluePoints?: number[];
  /** akinator */
  maxQuestions?: number;
  /** akinator: points by asked questions, one step per two questions. */
  akinatorPoints?: number[];
  questions: PackQuestion[];
}

export interface Pack {
  title: string;
  funFacts?: string[];
  rounds: PackRound[];
}

// ===== Live data (public, under /v4) =====

export type Phase = 'lobby' | 'intro' | 'question' | 'pause' | 'review' | 'roundEnd' | 'final';

export interface LiveState {
  phase: Phase;
  round: number;
  q: number;
  qKey: string;
  stage: 'bet' | 'answer' | null;
  /** Server time when the current timer started (shifted on resume). */
  startedAt: number;
  /** Timer length, ms. */
  duration: number;
  paused: boolean;
  /** While paused: elapsed ms of a question timer or remaining ms of a pause countdown. */
  pausedElapsed: number;
  /** pause phase: the answer for the current question is already shown. */
  revealed: boolean;
  /** pause phase: server time of auto-advance; null — wait for the admin. */
  pauseEndsAt: number | null;
  showBoard: boolean;
}

export interface RoundMeta {
  title: string;
  description: string;
  type: QType;
  count: number;
  scored: boolean;
  reveal: 'each' | 'end';
}

export interface PublicQuestion {
  type: QType;
  round: number;
  q: number;
  total: number;
  prompt?: string;
  topic?: string;
  emoji?: string;
  image?: string;
  audio?: string;
  video?: string;
  options?: string[];
  /** order: shuffled items */
  items?: string[];
  cluesTotal?: number;
  cluePoints?: number[];
  maxQuestions?: number;
  points?: number;
  betCap?: number;
}

export interface PublicClue {
  text?: string;
  image?: string;
  at: number;
}

export interface Reveal {
  round: number;
  q: number;
  type: QType;
  prompt?: string;
  topic?: string;
  emoji?: string;
  image?: string;
  answer: string;
  explain?: string;
  options?: string[];
  correct?: number;
  number?: number;
  items?: string[];
}

export interface Team {
  name: string;
  color: string;
  order: number;
}

export interface Player {
  name: string;
  team: string;
}

export interface Answer {
  value: string;
  by: string;
  name: string;
  at: number;
}

export interface Judge {
  correct?: boolean | null;
  /** Manual override of points. */
  points?: number | null;
}

export interface Result {
  value: string | null;
  name: string | null;
  points: number;
  correct: boolean | null;
  note?: string;
}

export interface ChatMessage {
  uid: string;
  name: string;
  text: string;
  at: number;
}

export const AKINATOR_REPLIES = ['ДА', 'НЕТ', 'СКОРЕЕ ДА', 'СКОРЕЕ НЕТ', 'ЧАСТИЧНО', 'НЕ ЗНАЮ'] as const;
export type AkinatorReply = (typeof AKINATOR_REPLIES)[number];

export interface AkinatorQuestion {
  text: string;
  by: string;
  name: string;
  at: number;
}
