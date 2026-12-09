/**
 * Text of PowerPoint (.pptx) and Word (.docx) files, read straight from their XML.
 *
 * Only the `<a:t>` / `<w:t>` text runs are taken, with regular expressions rather than an XML
 * parser, so entity tricks in a hostile file have nothing to expand.
 */
import { Package } from "./package.ts";
import { unescapeXml } from "./xml.ts";

const SLIDE = /^ppt\/slides\/slide(\d+)\.xml$/;
// Paragraphs end at a closing tag; splitting on it keeps hostile input linear in time.
const PARAGRAPH_END = /<\/(?:a|w):p>|<(?:a|w):p\/>/;
const RUN = /<(a|w):t(?: [^>]*)?>([^<]*)<\/\1:t>/g;

/** The text of each slide of a .pptx, in slide order. */
export function slides(data: Uint8Array): string[] {
  const pack = new Package(data);
  const names = numbered(pack.names, SLIDE);
  pack.checkParts(names);
  return names.map((name) => lines(pack.read(name)).join("\n"));
}

/** The paragraphs of a .docx, in document order. */
export function paragraphs(data: Uint8Array): string[] {
  return lines(new Package(data).read("word/document.xml"));
}

/** The names matching ``pattern``, ordered by the number it captures. */
export function numbered(names: readonly string[], pattern: RegExp): string[] {
  const found = names.flatMap((name) => {
    const match = pattern.exec(name);
    return match ? [{ name, number: Number(match[1]) }] : [];
  });
  return found.sort((a, b) => a.number - b.number).map((part) => part.name);
}

function lines(xml: string): string[] {
  const found = xml
    .split(PARAGRAPH_END)
    .map((paragraph) => unescapeXml(Array.from(paragraph.matchAll(RUN), (r) => r[2]).join("")));
  return found.filter((line) => line.trim());
}
