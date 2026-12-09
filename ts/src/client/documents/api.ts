/** Reading the file of a document node through its Download button. */

import { DEFAULT_MAX_DOWNLOAD, nodePath } from "../base.ts";
import { commandRedirect } from "../commands.ts";
import { NotFoundError, OlatError } from "../errors.ts";
import { type ComponentEvent, parseEvent } from "../events.ts";
import type { OlatHttp } from "../http.ts";
import { parseHtml } from "../parsing/html.ts";
import { type FileContent, fetchFile } from "../transfer.ts";

/** The event of a document node's Download button, if the page has one. */
export function downloadEvent(html: string): ComponentEvent | null {
  for (const link of parseHtml(html).querySelectorAll("a[onclick*='run.download']")) {
    const event = parseEvent(link.getAttribute("onclick"));
    if (event?.kind === "component" && event.params.cid === "run.download") {
      return event;
    }
  }
  return null;
}

/** The file name and bytes of a document node's file, held only in memory. */
export async function readDocument(
  http: OlatHttp,
  course: string,
  node: string,
  maxBytes = DEFAULT_MAX_DOWNLOAD,
): Promise<FileContent> {
  const { html } = await http.getPage(nodePath(course, node));
  const event = downloadEvent(html);
  if (!event) {
    throw new NotFoundError(`node ${node} is not a document or offers no download`);
  }
  const target = commandRedirect(await http.postEvent(html, event));
  if (target === null) {
    throw new OlatError("OLAT did not hand out a download link");
  }
  const { data, name } = await fetchFile(http, target, maxBytes);
  return { name: name || `node ${node}`, data };
}
