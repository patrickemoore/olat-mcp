import { type HTMLElement, parse } from "node-html-parser";

/** Turns the body of an HTML file into Markdown. */
export type HtmlToMarkdown = (body: HTMLElement) => string;

/** File types read as plain text. */
// biome-ignore format: grouped on two lines
export const TEXT_SUFFIXES = [
  ".txt", ".md", ".csv", ".tex", ".bib", ".py", ".r", ".java", ".c", ".cpp", ".js", ".sql",
  ".json", ".xml", ".yaml", ".yml", ".ttl",
] as const;

/** The paragraphs of a text file, decoded as UTF-8 (or Latin-1 if that fails). */
export function text(data: Uint8Array): string[] {
  const decoded = decode(data).replaceAll("\r\n", "\n");
  return decoded.split("\n\n").filter((paragraph) => paragraph.trim());
}

/** An HTML file as Markdown, or as plain text when no converter is given. */
export function html(data: Uint8Array, toMarkdown: HtmlToMarkdown = plainText): string[] {
  const root = parse(new TextDecoder().decode(data));
  return [toMarkdown(root.querySelector("body") ?? root)];
}

function plainText(body: HTMLElement): string {
  return body.structuredText;
}

function decode(data: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return latin1(data);
  }
}

function latin1(data: Uint8Array): string {
  const chunks: string[] = [];
  for (let start = 0; start < data.length; start += 8192) {
    chunks.push(String.fromCharCode(...data.subarray(start, start + 8192)));
  }
  return chunks.join("");
}
