/** Collects everything in a course that can change: menu entries, files and forum threads. */
import { nodeUrl, type OlatClient, type TreeNode } from "../../client/index.ts";
import { parseDate } from "../../client/parsing/dates.ts";

/** One thing in a course. ``key`` names it for first-seen tracking. */
export interface Item {
  kind: string;
  title: string;
  where: string;
  url: string;
  key: string;
  modified?: Date | null;
}

/** Every menu entry, file (in all subfolders) and forum thread of ``course``. */
export async function scanCourse(olat: OlatClient, course: string): Promise<Item[]> {
  const tree = await olat.courseTree(course);
  const title = tree[0]?.title ?? course;
  const items: Item[] = [];
  for (const node of tree.slice(1)) {
    const url = nodeUrl(course, node.id);
    items.push({ kind: "page", title: node.title, where: title, url, key: `${course}/${node.id}` });
    const where = `${title} > ${node.title}`;
    if (node.type === "folder") {
      items.push(...(await scanFiles(olat, course, node, where, "")));
    } else if (node.type === "forum") {
      items.push(...(await scanThreads(olat, course, node, where)));
    }
  }
  return items;
}

async function scanFiles(
  olat: OlatClient,
  course: string,
  node: TreeNode,
  where: string,
  path: string,
): Promise<Item[]> {
  const items: Item[] = [];
  for (const entry of await olat.listFolder(course, node.id, path)) {
    const inner = `${path}/${entry.name}`.replace(/^\/+/, "");
    if (entry.isFolder) {
      items.push(...(await scanFiles(olat, course, node, where, inner)));
    } else {
      const key = `${course}/${node.id}/${inner}/${entry.size}`;
      const here = `${where}/${path}`.replace(/\/+$/, "");
      items.push({
        kind: "file",
        title: entry.name,
        where: here,
        url: nodeUrl(course, node.id),
        key,
      });
    }
  }
  return items;
}

async function scanThreads(olat: OlatClient, course: string, node: TreeNode, where: string) {
  const url = nodeUrl(course, node.id);
  return (await olat.forumThreads(course, node.id)).map(
    (t): Item => ({
      kind: "forum thread",
      title: t.title,
      where,
      url,
      key: "",
      modified: parseDate(t.lastModified),
    }),
  );
}
