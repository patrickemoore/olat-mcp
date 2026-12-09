/** Text of Excel (.xlsx) files: each sheet's rows as tab-separated lines. */
import { numbered } from "./office.ts";
import { Package } from "./package.ts";
import { captures, unescapeXml } from "./xml.ts";

const SHEET = /^xl\/worksheets\/sheet(\d+)\.xml$/;
const TEXT = /<t(?: [^>]*)?>([^<]*)<\/t>/g;
// Rows, cells and strings are found by splitting on closing tags, never with a lazy `.*?`
// across the document, so a hostile file with unclosed tags still takes linear time.
const ROW_START = /<row[ >]/;
const CELL = /<c((?: [^>]*?)?)(\/?)>/g;
const VALUE = /<v>([^<]*)<\/v>/;

/** The rows of each sheet of an .xlsx, in sheet order. */
export function sheets(data: Uint8Array): string[] {
  const pack = new Package(data);
  const shared = sharedStrings(pack);
  const names = numbered(pack.names, SHEET);
  pack.checkParts(names);
  return names.map((name) => rows(pack.read(name), shared).join("\n"));
}

function sharedStrings(pack: Package): string[] {
  if (!pack.names.includes("xl/sharedStrings.xml")) {
    return [];
  }
  const items = pack.read("xl/sharedStrings.xml").split("</si>").slice(0, -1);
  return items.map((item) => unescapeXml(captures(item, TEXT).join("")));
}

function rows(xml: string, shared: readonly string[]): string[] {
  const found: string[] = [];
  for (const piece of xml.split("</row>")) {
    const parts = piece.split(ROW_START);
    const row = parts.length > 1 ? cells(parts.at(-1) ?? "", shared).join("\t") : "";
    if (row.trim()) {
      found.push(row.replace(/\t+$/, ""));
    }
  }
  return found;
}

function cells(row: string, shared: readonly string[]): string[] {
  const found: string[] = [];
  for (const piece of row.split("</c>")) {
    for (const match of piece.matchAll(CELL)) {
      const body = match[2] ? "" : piece.slice(match.index + match[0].length);
      found.push(cell(match[1] ?? "", body, shared));
    }
  }
  return found;
}

function cell(attributes: string, body: string, shared: readonly string[]): string {
  if (attributes.includes('t="inlineStr"')) {
    return unescapeXml(captures(body, TEXT).join(""));
  }
  const value = VALUE.exec(body)?.[1];
  if (value === undefined) {
    return "";
  }
  if (attributes.includes('t="s"') && /^\d+$/.test(value) && Number(value) < shared.length) {
    return shared[Number(value)] ?? "";
  }
  return unescapeXml(value);
}
