/** PDF text with the serverless build of PDF.js, page by page. */
import { extractText, getDocumentProxy } from "unpdf";
import { ExtractError } from "./errors.ts";

/** Lecture scripts stay well below; keeps a hostile file from running long. */
export const MAX_PAGES = 1000;

/** Pages to read, counted from 1; both ends are included. */
export interface PageRange {
  first: number;
  last?: number;
}

/** The text of some pages of a PDF and where they sit in it. */
export interface PdfPages {
  /** The number of the first page in ``texts``. */
  first: number;
  texts: string[];
  /** All pages in the file. */
  total: number;
}

/** The text of each page of a PDF, or of the pages in ``range``. */
export async function pdfPages(data: Uint8Array, range?: PageRange): Promise<PdfPages> {
  const document = await open(data);
  try {
    const total = document.numPages;
    const first = Math.max(1, range?.first ?? 1);
    const last = Math.min(total, MAX_PAGES, range?.last ?? total);
    const pages = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
    const { text } = await extractText(document, { pages });
    return { first, texts: text, total };
  } finally {
    await document.loadingTask.destroy();
  }
}

async function open(data: Uint8Array) {
  try {
    // PDF.js takes ownership of the buffer it reads, so it gets a copy.
    return await getDocumentProxy(data.slice(), { verbosity: 0 });
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw new ExtractError("the PDF is password protected");
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new ExtractError(`not a readable PDF: ${reason}`);
  }
}
