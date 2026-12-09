import { ExtractError } from "./errors.ts";

type Json = Record<string, unknown>;

/** Each cell of an .ipynb file: Markdown as is, code in a fenced block, outputs left out. */
export function cells(data: Uint8Array): string[] {
  let notebook: unknown;
  try {
    notebook = JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw unreadable();
  }
  if (!isObject(notebook) || !Array.isArray(notebook.cells)) {
    throw unreadable();
  }
  const language = kernelLanguage(notebook.metadata);
  return notebook.cells.map((cell: unknown) => cellText(cell, language));
}

function kernelLanguage(metadata: unknown = {}): string {
  const kernelspec = isObject(metadata) ? (metadata.kernelspec ?? {}) : undefined;
  if (!isObject(kernelspec)) {
    throw unreadable();
  }
  return typeof kernelspec.language === "string" ? kernelspec.language : "";
}

function cellText(cell: unknown, language: string): string {
  if (!isObject(cell) || !("source" in cell) || !("cell_type" in cell)) {
    throw unreadable();
  }
  const source = cell.source;
  if (Array.isArray(source) && !source.every((line) => typeof line === "string")) {
    throw unreadable();
  }
  const text = Array.isArray(source) ? source.join("") : String(source);
  if (cell.cell_type === "code" && text.trim()) {
    return `\`\`\`${language}\n${text.trim()}\n\`\`\``;
  }
  return text;
}

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unreadable(): ExtractError {
  return new ExtractError("not a readable Jupyter notebook");
}
