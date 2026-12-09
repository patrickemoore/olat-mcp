/**
 * Text from course files (PDF, PowerPoint, Word, Excel, notebooks, plain text and HTML), read
 * in memory and never saved.
 */
export { ExtractError } from "./errors.ts";
export { type Extracted, type ExtractOptions, extractText } from "./formats.ts";
export { PART_CHARS, paginate } from "./pages.ts";
export type { PageRange } from "./pdf.ts";
export type { HtmlToMarkdown } from "./plain.ts";
