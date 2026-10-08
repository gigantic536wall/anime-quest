import type { Pack, PackQuestion, PackRound, QType } from '../types';

const TYPES: QType[] = ['text', 'choice', 'number', 'order', 'clues', 'akinator', 'bet'];

function isStr(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function checkQuestion(round: PackRound, q: PackQuestion, where: string, errors: string[]) {
  if (!isStr(q.answer)) errors.push(`${where}: нет поля answer (правильный ответ)`);
  if (q.accept !== undefined && !(Array.isArray(q.accept) && q.accept.every(isStr))) {
    errors.push(`${where}: accept должен быть списком строк`);
  }
  switch (round.type) {
    case 'choice':
      if (!Array.isArray(q.options) || q.options.length < 2) errors.push(`${where}: нужен options — минимум 2 варианта`);
      else if (!Number.isInteger(q.correct) || q.correct! < 0 || q.correct! >= q.options.length) {
        errors.push(`${where}: correct — номер правильного варианта с нуля (0..${q.options.length - 1})`);
      }
      if (!isStr(q.prompt)) errors.push(`${where}: нет prompt (текст вопроса)`);
      break;
    case 'number':
      if (typeof q.number !== 'number') errors.push(`${where}: нужно числовое поле number`);
      if (!isStr(q.prompt)) errors.push(`${where}: нет prompt`);
      break;
    case 'order':
      if (!Array.isArray(q.items) || q.items.length < 3 || !q.items.every(isStr)) {
        errors.push(`${where}: нужен items — минимум 3 строки в правильном порядке`);
      }
      if (!isStr(q.prompt)) errors.push(`${where}: нет prompt`);
      break;
    case 'clues':
      if (!Array.isArray(q.clues) || q.clues.length < 2) errors.push(`${where}: нужен clues — минимум 2 подсказки`);
      else
        q.clues.forEach((c, i) => {
          if (!isStr(c.text) && !isStr(c.image)) errors.push(`${where}, подсказка ${i + 1}: нужен text или image`);
          if (typeof c.time !== 'number' || c.time <= 0) errors.push(`${where}, подсказка ${i + 1}: нужен time в секундах`);
        });
      break;
    case 'bet':
      if (!isStr(q.topic)) errors.push(`${where}: нужен topic — тема, которую видно во время ставок`);
      if (!isStr(q.prompt)) errors.push(`${where}: нет prompt`);
      break;
    case 'text':
      if (!isStr(q.prompt) && !isStr(q.emoji) && !isStr(q.image) && !isStr(q.audio) && !isStr(q.video)) {
        errors.push(`${where}: вопросу нужен prompt, emoji или медиа`);
      }
      break;
    case 'akinator':
      break;
  }
}

/** Returns a list of human-readable problems; an empty list means the pack is usable. */
export function validatePack(raw: unknown): { pack: Pack | null; errors: string[] } {
  const errors: string[] = [];
  const pack = raw as Pack;
  if (!pack || typeof pack !== 'object') return { pack: null, errors: ['Файл не похож на пакет вопросов'] };
  if (!isStr(pack.title)) errors.push('Нет title (название пакета)');
  if (!Array.isArray(pack.rounds) || pack.rounds.length === 0) {
    errors.push('Нет rounds (список раундов)');
    return { pack: null, errors };
  }
  const ids = new Set<string>();
  pack.rounds.forEach((round, ri) => {
    const where = `Раунд ${ri} «${round?.title ?? '?'}»`;
    if (!isStr(round.id)) errors.push(`${where}: нет id`);
    else if (ids.has(round.id)) errors.push(`${where}: id «${round.id}» повторяется`);
    else ids.add(round.id);
    if (!isStr(round.title)) errors.push(`${where}: нет title`);
    if (!isStr(round.description)) errors.push(`${where}: нет description (правила раунда)`);
    if (!TYPES.includes(round.type)) errors.push(`${where}: type должен быть одним из ${TYPES.join(', ')}`);
    if (round.reveal !== undefined && round.reveal !== 'each' && round.reveal !== 'end') {
      errors.push(`${where}: reveal — 'each' или 'end'`);
    }
    if (!Array.isArray(round.questions) || round.questions.length === 0) {
      errors.push(`${where}: нет вопросов`);
      return;
    }
    round.questions.forEach((q, qi) => checkQuestion(round, q, `${where}, вопрос ${qi + 1}`, errors));
  });
  return { pack: errors.length ? null : pack, errors };
}
