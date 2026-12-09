/** Reading one JSON object that starts at a given place in a longer text. */

/** The JSON object starting at ``start`` in ``text``, or null if there is none. */
export function jsonObjectAt(text: string, start: number): Record<string, unknown> | null {
  const end = objectEnd(text, start);
  if (end === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(text.slice(start, end));
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** The index just after the brace that closes the one at ``start``, skipping strings. */
function objectEnd(text: string, start: number): number | null {
  if (text[start] !== "{") {
    return null;
  }
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      i = stringEnd(text, i);
    } else if (char === "{" || char === "[") {
      depth++;
    } else if ((char === "}" || char === "]") && --depth === 0) {
      return i + 1;
    }
  }
  return null;
}

/** The index of the quote that closes the string opening at ``start`` (or the text's end). */
function stringEnd(text: string, start: number): number {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === "\\") {
      i++;
    } else if (text[i] === '"') {
      return i;
    }
  }
  return text.length;
}
