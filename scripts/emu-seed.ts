// Local rehearsal: creates a test host account in the Firebase emulator, loads the pack and teams.
// Run while `npm run emu` is up: npm run emu:seed   → then open http://localhost:5173/#admin (npm run dev:emu)
import { readFileSync } from 'node:fs';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import * as engine from '../src/admin/engine';
import { EMULATOR } from '../src/config';
import { auth } from '../src/firebase';
import type { Pack } from '../src/types';

// Emulator-only test account; it does not exist in the real project.
const EMAIL = 'host@example.test';
const PASSWORD = 'rehearsal-only';

if (!EMULATOR) throw new Error('Run through npm run emu:seed (vite-node --mode emulator)');

const file = process.argv[2] ?? 'packs/anime-quest-4.json';
const cred = await createUserWithEmailAndPassword(auth, EMAIL, PASSWORD).catch(() => signInWithEmailAndPassword(auth, EMAIL, PASSWORD));
await fetch(`http://127.0.0.1:9000/admins/${cred.user.uid}.json?ns=demo-anime-quest-default-rtdb`, {
  method: 'PUT',
  headers: { Authorization: 'Bearer owner' },
  body: 'true',
});
await engine.loadPack(JSON.parse(readFileSync(file, 'utf8')) as Pack);
await engine.setupTeams(['Акацуки', 'Соломенные шляпы', 'Отряд разведки', 'Клуб Хост']);
console.log(`Готово. Ведущий: ${EMAIL} / ${PASSWORD}. Пакет: ${file}`);
process.exit(0);
