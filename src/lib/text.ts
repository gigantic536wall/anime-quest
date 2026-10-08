/** Lower case, ё→е, only letters and digits. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Typos allowed for an answer of this length. */
function allowedTypos(len: number): number {
  if (len < 5) return 0;
  if (len < 10) return 1;
  return 2;
}

/** True when the value equals one of the variants, with small typos tolerated. */
export function matchesAnswer(value: string, variants: string[]): boolean {
  const v = normalize(value);
  if (!v) return false;
  return variants.some((variant) => {
    const target = normalize(variant);
    if (!target) return false;
    return v === target || levenshtein(v, target) <= allowedTypos(target.length);
  });
}
