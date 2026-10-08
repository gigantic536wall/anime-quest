import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, ref, type DatabaseReference } from 'firebase/database';
import { EMULATOR, emulatorConfig, firebaseConfig, isConfigured, ROOT } from './config';

const app = isConfigured ? initializeApp(EMULATOR ? emulatorConfig : firebaseConfig) : null;

export const auth = app ? getAuth(app) : null!;
export const db = app ? getDatabase(app) : null!;

if (app && EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
}

/** Reference inside the v4 root: dbRef('live/state'). */
export function dbRef(path: string): DatabaseReference {
  return ref(db, path ? `${ROOT}/${path}` : ROOT);
}

export const path = {
  state: 'live/state',
  round: 'live/round',
  question: 'live/question',
  answered: 'live/answered',
  rounds: 'rounds',
  funFacts: 'funFacts',
  teams: 'teams',
  players: 'players',
  banned: 'banned',
  answers: (qKey: string) => `answers/${qKey}`,
  answer: (qKey: string, team: string) => `answers/${qKey}/${team}`,
  bets: (qKey: string) => `bets/${qKey}`,
  bet: (qKey: string, team: string) => `bets/${qKey}/${team}`,
  clues: (qKey: string) => `clues/${qKey}`,
  akq: (qKey: string, team: string) => `akq/${qKey}/${team}`,
  aka: (qKey: string, team: string) => `aka/${qKey}/${team}`,
  reveals: 'reveals',
  reveal: (qKey: string) => `reveals/${qKey}`,
  results: 'results',
  result: (qKey: string) => `results/${qKey}`,
  adjust: 'adjust',
  judge: (qKey: string) => `judge/${qKey}`,
  pack: 'secret/pack',
  shuffle: (qKey: string) => `secret/shuffle/${qKey}`,
  chatGlobal: 'chat/global',
  chatTeam: (team: string) => `chat/teams/${team}`,
};

export function qKeyOf(round: number, q: number): string {
  return `r${round}q${q}`;
}
