/** Folder calls: listing a folder node and reading files from it. */

import { DEFAULT_MAX_DOWNLOAD, nodePath } from "../base.ts";
import { commandRedirect } from "../commands.ts";
import { NotFoundError, OlatError, quoted } from "../errors.ts";
import type { OlatHttp } from "../http.ts";
import { isFolderPage } from "../parsing/content.ts";
import { type FileContent, fetchFile } from "../transfer.ts";
import { type FolderEntry, parseFolder } from "./parse.ts";
import { folderPath } from "./path.ts";

/** Files and subfolders at ``path`` inside a folder node. */
export async function listFolder(
  http: OlatHttp,
  course: string,
  node: string,
  path = "",
): Promise<FolderEntry[]> {
  const { html } = await http.getPage(nodePath(course, node) + folderPath(path));
  if (!isFolderPage(html)) {
    throw new NotFoundError(`node ${node} is not a folder or not accessible`);
  }
  return parseFolder(html);
}

/** The name and bytes of the file at ``path`` in a folder node, held only in memory. */
export async function readFile(
  http: OlatHttp,
  course: string,
  node: string,
  path: string,
  maxBytes = DEFAULT_MAX_DOWNLOAD,
): Promise<FileContent> {
  const trimmed = path.replace(/^\/+|\/+$/g, "");
  const cut = trimmed.lastIndexOf("/");
  const name = trimmed.slice(cut + 1);
  const { html } = await http.getPage(
    nodePath(course, node) + folderPath(trimmed.slice(0, Math.max(cut, 0))),
  );
  const entry = parseFolder(html).find((e) => e.name === name);
  if (!entry?.download || entry.isFolder) {
    throw new NotFoundError(`no downloadable file ${quoted(path)} in node ${node}`);
  }
  const target = commandRedirect(await http.postEvent(html, entry.download));
  if (target === null) {
    throw new OlatError("OLAT did not hand out a download link");
  }
  return { name, data: (await fetchFile(http, target, maxBytes)).data };
}
