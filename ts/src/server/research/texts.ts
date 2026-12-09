/**
 * The text of recently read files, shared by read_file and fetch.
 *
 * Files are downloaded into memory and dropped once their text is out. PDFs are read a few
 * pages at a time (each page costs CPU time, which a Worker has little of per request); other
 * files are read whole and split into parts of about 5,000 tokens.
 */
import { BASE_URL, type FileContent, type OlatClient, ValueError } from "../../client/index.ts";
import { toMarkdown } from "../../client/parsing/markdown.ts";
import { extractText, paginate } from "../../extract/index.ts";
import type { TextCache } from "./text-cache.ts";

/** Leaves room in a 512 MiB Cloud Run instance and a 128 MiB Worker. */
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
/** PDF pages per part unless the host says otherwise: about 10 ms of CPU on a Worker. */
export const PDF_PAGES = 2;
const htmlToMarkdown = (body: Parameters<typeof toMarkdown>[0]) => toMarkdown(body, BASE_URL);

/** Some consecutive parts of a file's text, from part ``first``, out of ``total`` parts. */
export interface FileParts {
  name: string;
  first: number;
  texts: string[];
  total: number;
}

/** File texts by course, node and path; an empty path means a document node. */
export class FileTexts {
  readonly #cache: TextCache;
  readonly #pdfPages: number;

  constructor(cache: TextCache, pdfPages = PDF_PAGES) {
    this.#cache = cache;
    this.#pdfPages = Math.max(1, Math.floor(pdfPages));
  }

  /** The parts of the file's text that include ``part`` (counted from 1). */
  async get(
    olat: OlatClient,
    course: string,
    node: string,
    path: string,
    part = 1,
  ): Promise<FileParts> {
    const key = JSON.stringify([course, node, path]);
    const cached = (await this.#load(key)) ?? (await this.#load(`${key}#${part}`));
    if (cached !== null) {
      return cached;
    }
    const file = await (path
      ? olat.readFile(course, node, path, { maxBytes: MAX_FILE_BYTES })
      : olat.readDocument(course, node, { maxBytes: MAX_FILE_BYTES }));
    const pdf = file.name.toLowerCase().endsWith(".pdf");
    const parts = pdf ? await this.#pdfPart(file, part) : await wholeFile(file);
    if (part >= 1 && part <= parts.total) {
      await this.#cache.put(pdf ? `${key}#${part}` : key, JSON.stringify(parts));
    }
    return parts;
  }

  async #load(key: string): Promise<FileParts | null> {
    const text = await this.#cache.get(key);
    return text === null ? null : (JSON.parse(text) as FileParts);
  }

  async #pdfPart(file: FileContent, part: number): Promise<FileParts> {
    const size = this.#pdfPages;
    const first = (part - 1) * size + 1;
    const pages = { first, last: first + size - 1 };
    const doc = await extractText(file.name, file.data, { pages });
    const total = Math.max(1, Math.ceil(doc.total / size));
    let text = doc.sections.join("\n\n") || doc.emptyNote;
    if (part >= 1 && part < total) {
      const shown = `Pages ${first}-${pages.last} of ${doc.total}`;
      text = `${text}\n\n(${shown}. Read on with part ${part + 1} of ${total}.)`;
    }
    return { name: file.name, first: part, texts: [text], total };
  }
}

async function wholeFile(file: FileContent): Promise<FileParts> {
  const doc = await extractText(file.name, file.data, { htmlToMarkdown });
  const texts = paginate(doc.sections);
  const parts = texts.length > 0 ? texts : [doc.emptyNote];
  return { name: file.name, first: 1, texts: parts, total: parts.length };
}

/** The text of ``part``; raise {@link ValueError} if the file has no such part. */
export function pick(parts: FileParts, part: number): string {
  const text = part >= 1 && part <= parts.total ? parts.texts[part - parts.first] : undefined;
  if (text === undefined) {
    throw new ValueError(`part must be between 1 and ${parts.total}`);
  }
  return text;
}
