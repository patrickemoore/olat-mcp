/** Ranking for search: how many of the query's words a title contains, as whole words. */

const WORD = /[\p{L}\p{N}_]+/gu;
// Words that would match almost every title, so they don't count towards a hit.
// biome-ignore format: grouped on a few lines
const STOP = new Set([
  "a", "an", "and", "are", "at", "about", "by", "do", "does", "for", "from", "how", "i",
  "in", "is", "it", "my", "of", "on", "or", "the", "to", "was", "what", "when", "where",
  "which", "who", "why", "will", "with",
]);

/** The distinct words of ``text``, case-folded, without stop words. */
export function words(text: string): Set<string> {
  return new Set((text.toLowerCase().match(WORD) ?? []).filter((w) => !STOP.has(w)));
}

/** How many words of ``query`` are also in ``other``. */
export function overlap(query: Set<string>, other: ReadonlySet<string>): number {
  let count = 0;
  for (const word of query) {
    count += other.has(word) ? 1 : 0;
  }
  return count;
}
