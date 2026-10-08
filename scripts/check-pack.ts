// Checks question packs before a game: npm run check-pack [file ...]
import { readFileSync } from 'node:fs';
import { validatePack } from '../src/lib/validatePack';

const files = process.argv.slice(2);
if (files.length === 0) files.push('packs/anime-quest-4.json', 'packs/example.json');

let failed = false;
for (const file of files) {
  const { pack, errors } = validatePack(JSON.parse(readFileSync(file, 'utf8')));
  if (pack) {
    const total = pack.rounds.reduce((s, r) => s + r.questions.length, 0);
    console.log(`OK  ${file}: ${pack.rounds.length} раундов, ${total} вопросов`);
  } else {
    failed = true;
    console.log(`ERR ${file}`);
    for (const e of errors) console.log(`    ${e}`);
  }
}
process.exit(failed ? 1 : 0);
