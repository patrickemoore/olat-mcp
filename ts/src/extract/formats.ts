/** Pick the reader for a file by its name and turn it into labelled sections of text. */
import { ExtractError } from "./errors.ts";
import { cells } from "./notebook.ts";
import { paragraphs, slides } from "./office.ts";
import { type PageRange, pdfPages } from "./pdf.ts";
import { type HtmlToMarkdown, html, TEXT_SUFFIXES, text } from "./plain.ts";
import { sheets } from "./sheets.ts";

/** The text of a file: one section per page, slide or sheet, or paragraphs for other files. */
export interface Extracted {
  sections: string[];
  /** Why there are no sections, when there are none. */
  emptyNote: string;
  /** Pages, slides or sheets in the whole file, or the number of paragraphs read. */
  total: number;
}

/** How to read a file. */
export interface ExtractOptions {
  /** PDF only: the pages to read, so a long file can be read in several calls. */
  pages?: PageRange;
  /** Converts HTML files to Markdown; without it they come out as plain text. */
  htmlToMarkdown?: HtmlToMarkdown;
}

interface Raw {
  first: number;
  texts: string[];
  total: number;
}

type Reader = (data: Uint8Array, options: ExtractOptions) => Raw | Promise<Raw>;

const all = (texts: string[]): Raw => ({ first: 1, texts, total: texts.length });

const READERS: Record<string, [string, Reader]> = {
  ".pdf": ["Page", (data, options) => pdfPages(data, options.pages)],
  ".pptx": ["Slide", (data) => all(slides(data))],
  ".docx": ["", (data) => all(paragraphs(data))],
  ".xlsx": ["Sheet", (data) => all(sheets(data))],
  ".ipynb": ["", (data) => all(cells(data))],
  ".html": ["", (data, options) => all(html(data, options.htmlToMarkdown))],
  ".htm": ["", (data, options) => all(html(data, options.htmlToMarkdown))],
  ...Object.fromEntries(TEXT_SUFFIXES.map((suffix) => [suffix, ["", (data) => all(text(data))]])),
};

/**
 * The text of the file ``name`` with content ``data``.
 *
 * @throws {ExtractError} If the file type has no text this module can read, or the file is
 *   broken, encrypted or too large.
 */
export async function extractText(
  name: string,
  data: Uint8Array,
  options: ExtractOptions = {},
): Promise<Extracted> {
  const suffix = suffixOf(name);
  const reader = Object.hasOwn(READERS, suffix) ? READERS[suffix] : undefined;
  if (reader === undefined) {
    const known = Object.keys(READERS).sort().join(", ");
    const what = suffix || "files without an extension";
    throw new ExtractError(`can't read text from ${what}; supported: ${known}`);
  }
  const [label, read] = reader;
  const raw = await read(data, options);
  const sections = raw.texts.flatMap((section, i) =>
    label || section.trim() ? [labelled(label, raw.first + i, section)] : [],
  );
  if (raw.texts.some((section) => section.trim())) {
    return { sections, emptyNote: "", total: raw.total };
  }
  const emptyNote = "The file has no text layer (it may be scanned images).";
  return { sections: [], emptyNote, total: raw.total };
}

/** The extension of the last path segment, lower-cased, like Python's ``PurePath.suffix``. */
function suffixOf(name: string): string {
  const base = name.slice(name.replace(/\/+$/, "").lastIndexOf("/") + 1).replace(/\/+$/, "");
  const dot = base.lastIndexOf(".");
  return dot > 0 && dot < base.length - 1 ? base.slice(dot).toLowerCase() : "";
}

function labelled(label: string, number: number, text: string): string {
  return label ? `## ${label} ${number}\n\n${text.trim()}`.trimEnd() : text.trim();
}
