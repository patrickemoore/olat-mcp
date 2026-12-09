/** About 5,000 tokens: a long lecture is read in a few calls. */
export const PART_CHARS = 20_000;

/** Join ``sections`` into parts of at most ``size`` characters, splitting huge ones. */
export function paginate(sections: readonly string[], size = PART_CHARS): string[] {
  const parts: string[] = [];
  let current = "";
  for (const piece of sections.flatMap((section) => cut(section, size))) {
    if (current && current.length + 2 + piece.length > size) {
      parts.push(current);
      current = "";
    }
    current = current ? `${current}\n\n${piece}` : piece;
  }
  return current ? [...parts, current] : parts;
}

function cut(section: string, size: number): string[] {
  const pieces: string[] = [];
  for (let start = 0; start < section.length; start += size) {
    pieces.push(section.slice(start, start + size));
  }
  return pieces.length > 0 ? pieces : [section];
}
