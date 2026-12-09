/** Business path suffixes for places inside a folder node. */

import { ValueError } from "../errors.ts";

/** Business path suffix that opens ``path`` inside a folder node. */
export function folderPath(path: string): string {
  const parts = path.split("/").filter((part) => part !== "" && part !== ".");
  if (parts.includes("..")) {
    throw new ValueError("'..' is not allowed in folder paths");
  }
  return parts.length ? `/path%3D${quote(`~~${parts.join("~~")}`)}/0` : "";
}

/** Percent-encode like Python's ``quote(value, safe="~")``. */
function quote(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
