/** The readable content of a course node page. */

import { parseHtml, text } from "./html.ts";
import { toMarkdown } from "./markdown.ts";

const MAIN = "#o_main_center_content_inner";
// Page furniture inside the main content area that is not content.
const CHROME =
  "script, style, .o_toolbar, .o_button_group, .dropdown-menu, .o_table_toolbar, " +
  ".o_table_tools, .o_table_batch_buttons, .o_noti, .o_breadcrumb_bar, .sr-only, .modal, " +
  ".o_course_pagination, .o_empty_state";
const FOLDER = "tr.o_folder_row, .o_folder";

/** The readable content of a course node. */
export interface NodeContent {
  title: string;
  markdown: string;
  embedded: string[];
  isFolder: boolean;
}

/**
 * Extract the main content of a course node as Markdown.
 *
 * Single pages show their HTML in an iframe; their URLs are returned in ``embedded``
 * for the caller to fetch.
 */
export function parseNodeContent(html: string, baseUrl: string): NodeContent {
  const tree = parseHtml(html);
  const title = text(tree.querySelector("title"));
  const main = tree.querySelector(MAIN);
  if (!main) {
    return { title, markdown: "", embedded: [], isFolder: false };
  }
  const embedded = main
    .querySelectorAll("iframe[src]")
    .map((frame) => frame.getAttribute("src") ?? "")
    .filter(Boolean);
  const isFolder = main.querySelector(FOLDER) !== null;
  for (const junk of main.querySelectorAll(CHROME)) {
    junk.remove();
  }
  return { title, markdown: toMarkdown(main, baseUrl), embedded, isFolder };
}

/** Whether a course node page shows a folder (cheaper than {@link parseNodeContent}). */
export function isFolderPage(html: string): boolean {
  return Boolean(parseHtml(html).querySelector(MAIN)?.querySelector(FOLDER));
}
