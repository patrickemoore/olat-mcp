/** The paths of all files in a folder node, subfolders included, within fixed limits. */
import type { OlatClient } from "../../client/index.ts";

/** Course folders seen on OLAT go two or three levels deep. */
export const MAX_DEPTH = 4;
/** Folder pages loaded per node, so one huge folder can't stall a search. */
export const MAX_FOLDERS = 40;

/** Paths such as ``Slides/week1.pdf`` of the files in a folder node. */
export async function files(
  olat: OlatClient,
  course: string,
  node: string,
  maxFolders = MAX_FOLDERS,
): Promise<string[]> {
  const found: string[] = [];
  const todo = [""];
  for (let loaded = 0; todo.length > 0 && loaded < maxFolders; loaded++) {
    const path = todo.shift() ?? "";
    for (const entry of await olat.listFolder(course, node, path)) {
      const inner = path ? `${path}/${entry.name}` : entry.name;
      if (!entry.isFolder) {
        found.push(inner);
      } else if (inner.split("/").length - 1 < MAX_DEPTH) {
        todo.push(inner);
      }
    }
  }
  return found;
}
