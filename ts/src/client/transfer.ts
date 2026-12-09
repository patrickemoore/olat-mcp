/** Fetching a file OLAT handed out a download link for, into memory, within a size limit. */

import { OlatError } from "./errors.ts";
import type { OlatHttp } from "./http.ts";

const STAR_NAME = /filename\*\s*=\s*[\w-]+'[^']*'([^;]+)/i;
const NAME = /filename\s*=\s*"?([^";]+)"?/i;

/** A file held in memory, with the name OLAT gives it. */
export interface FileContent {
  name: string;
  data: Uint8Array;
}

/** A size limit for a file read into memory. */
export interface ReadOptions {
  /** The largest file to read, in bytes (default 200 MiB). */
  maxBytes?: number;
}

/** The file name in a ``Content-Disposition`` header, if it has one. */
export function attachmentName(disposition: string): string | null {
  const star = STAR_NAME.exec(disposition);
  if (star) {
    return unquote(star[1]?.trim() ?? "");
  }
  return NAME.exec(disposition)?.[1]?.trim() ?? null;
}

function unquote(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The bytes at mapper URL ``target`` and the file name OLAT gives them, if any. */
export function fetchFile(
  http: OlatHttp,
  target: string,
  maxBytes: number,
): Promise<{ data: Uint8Array; name: string | null }> {
  return http.withResponse(target, async (response) => {
    const name = attachmentName(response.headers.get("content-disposition") ?? "");
    return { data: await readLimited(response, maxBytes, name), name };
  });
}

async function readLimited(response: Response, maxBytes: number, name: string | null) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  for (let chunk = await reader?.read(); chunk && !chunk.done; chunk = await reader?.read()) {
    chunks.push(chunk.value);
    size += chunk.value.byteLength;
    if (size > maxBytes) {
      await reader?.cancel();
      throw new OlatError(`${name || "the file"} is larger than ${maxBytes} bytes`);
    }
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data;
}
