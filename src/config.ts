// Firebase web config: Firebase console → Project settings → General → Your apps → Web app → SDK setup (Config).
// These values are not secrets: browser apps always ship them. Access is controlled by database.rules.json.
export const firebaseConfig = {
  apiKey: 'AIzaSyCGkWhrIEg-WPUsS20QTIlVWCHt-WXS4ug',
  authDomain: 'anime-database-7d48e.firebaseapp.com',
  databaseURL: 'https://anime-database-7d48e-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'anime-database-7d48e',
  appId: '1:143822737117:web:5195d511264dbb80175534',
};

/** Local rehearsal against the Firebase emulator: npm run emu + npm run dev:emu (vite --mode emulator). */
export const EMULATOR = import.meta.env.MODE === 'emulator';

export const emulatorConfig = {
  apiKey: 'demo-key',
  authDomain: 'localhost',
  databaseURL: 'http://127.0.0.1:9000?ns=demo-anime-quest-default-rtdb',
  projectId: 'demo-anime-quest',
  appId: 'demo-app',
};

export const isConfigured =
  EMULATOR || (!firebaseConfig.apiKey.startsWith('PASTE') && !firebaseConfig.appId.startsWith('PASTE'));

/** Root of all v4 data in the database (old versions' data stays untouched and closed by the rules). */
export const ROOT = 'v4';
