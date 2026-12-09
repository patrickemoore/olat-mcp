/** Plain-text renderings of a course menu, a folder listing and a thread, for fetch. */
import type { FolderEntry, ForumPost, TreeNode } from "../../client/index.ts";

/** About 25,000 tokens; ChatGPT deep research reads files only through fetch. */
export const FETCH_PARTS = 5;

/** The menu as a nested Markdown list, with each node's type and fetch id suffix. */
export function outline(nodes: TreeNode[]): string {
  return nodes
    .map((n) => `${"  ".repeat(n.depth)}- ${n.title} (${n.type}, node ${n.id})`)
    .join("\n");
}

/** The files and subfolders of a folder as a Markdown list. */
export function folder(entries: FolderEntry[]): string {
  const lines = entries.map((e) =>
    e.isFolder ? `- ${e.name}/` : `- ${e.name} (${e.type}, ${e.size})`,
  );
  return `## Files\n\n${lines.join("\n") || "(empty)"}`;
}

/** The first ``limit`` of ``total`` parts of a file's text, with a note if there is more. */
export function fileText(parts: string[], total: number, limit = FETCH_PARTS): string {
  const text = parts.slice(0, limit).join("\n\n");
  const rest = total - Math.min(limit, parts.length);
  return rest <= 0 ? text : `${text}\n\n(${rest} more parts: read them with read_file.)`;
}

/** The posts of a forum thread, oldest first, as Markdown. */
export function posts(thread: ForumPost[]): string {
  return thread.map(post).join("\n\n");
}

function post(p: ForumPost): string {
  // Every line of the body is quoted, so a post can't fake a heading for another post.
  const body = splitLines(p.markdown)
    .map((line) => `> ${line}`)
    .join("\n");
  return `### ${oneLine(p.title)}\n\n${oneLine(p.author)}, ${p.date}\n\n${body}`;
}

/** Lines as Python's ``str.splitlines`` gives them: no trailing empty line. */
function splitLines(text: string): string[] {
  const lines = text.split(/\r\n|[\n\r\v\f\u0085\u2028\u2029]/);
  return lines.at(-1) === "" ? lines.slice(0, -1) : lines;
}

function oneLine(text: string): string {
  return text.split(/\s+/).filter(Boolean).join(" ");
}
