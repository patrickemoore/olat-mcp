/** Parser for the file table of a folder node. */

import type { HTMLElement } from "node-html-parser";
import type { FormEvent } from "../events.ts";
import { parseHtml, text } from "../parsing/html.ts";
import { columns, formEvent } from "../parsing/text.ts";

/** A file or subfolder in a folder node. */
export interface FolderEntry {
  name: string;
  isFolder: boolean;
  type: string;
  size: string;
  createdBy: string;
  download: FormEvent | null;
}

/** Parse the file table of a folder node. */
export function parseFolder(html: string): FolderEntry[] {
  const table = parseHtml(html).querySelector("table:has(tr.o_folder_row)");
  return table ? table.querySelectorAll("tr.o_folder_row").map((row) => entry(table, row)) : [];
}

function entry(table: HTMLElement, row: HTMLElement): FolderEntry {
  const cells = new Map([...columns(table, row)].map(([col, td]) => [col, text(td)]));
  const folder = row.getAttribute("data-upload-folder");
  return {
    name: folder || row.getAttribute("data-drag-file") || cells.get("o_col_title") || "",
    isFolder: folder !== undefined,
    type: cells.get("o_col_type") ?? "",
    size: cells.get("o_col_size") ?? "",
    createdBy: cells.get("o_col_createdBy") ?? "",
    download: formEvent(row.querySelector("a:has(i.o_icon_download)")),
  };
}
