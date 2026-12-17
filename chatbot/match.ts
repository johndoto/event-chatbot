/** What a typed name turned out to mean. */
export type Match<T> =
  | { status: 'match'; item: T }
  | { status: 'none' }
  | { status: 'many'; items: T[] };

const IGNORED = new Set(['the', 'event', 'conference', 'from', 'at', 'in', 'of']);

/** "Zoë O’Dell (Acme)" becomes ["zoe", "odell"]. */
function wordsOf(text: string): string[] {
  return text
    .replace(/\(.*?\)/g, ' ')
    .normalize('NFD') // splits ë into e + an accent mark
    .replace(/\p{M}/gu, '') // drops the accent marks
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .split(/[\s-]+/)
    .filter(Boolean);
}

/** How many letters must be added, removed or changed to turn one word into another. */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** Longer words may have more typos. Words under 4 letters must be exact. */
function isTypoOf(typed: string, word: string): boolean {
  const allowed = typed.length >= 8 ? 2 : typed.length >= 4 ? 1 : 0;
  return editDistance(typed, word) <= allowed;
}

/**
 * Finds what someone meant by a typed name, strictest reading first: the whole name, then part of
 * it, then part of it with typos. It never guesses between two: it returns both.
 *
 * `hint` is something people add to a name, like a company in "Priya from Hollowell". Hint words may
 * narrow a match down, but never make one on their own.
 */
export function matchName<T extends { name: string; hint?: string }>(typed: string, items: T[]): Match<T> {
  const typedWords = wordsOf(typed);
  const words = typedWords.filter((word) => !IGNORED.has(word) && !/^\d{4}$/.test(word));
  if (words.length === 0) return { status: 'none' };

  const named = items.map((item) => ({ item, words: wordsOf(item.name), hints: wordsOf(item.hint ?? '') }));
  const reads = (n: (typeof named)[number], same: (typed: string, word: string) => boolean) =>
    words.every((word) => [...n.words, ...n.hints].some((w) => same(word, w))) &&
    words.some((word) => n.words.some((w) => same(word, w)));
  const readings = [
    named.filter((n) => n.words.join(' ') === typedWords.join(' ')),
    named.filter((n) => reads(n, (a, b) => a === b)),
    named.filter((n) => reads(n, isTypoOf)),
  ];
  const found = readings.find((reading) => reading.length > 0)?.map((n) => n.item) ?? [];

  if (found.length === 0) return { status: 'none' };
  if (found.length === 1) return { status: 'match', item: found[0] };
  return { status: 'many', items: found };
}
