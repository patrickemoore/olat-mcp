/**
 * What search looks through in one course: its menu, page text, file names, forum threads.
 *
 * Thread posts are not read, because opening a thread marks it as read on OLAT.
 */
import {
  BASE_URL,
  type Course,
  nodeUrl,
  type OlatClient,
  type TreeNode,
} from "../../client/index.ts";
import type { DocId } from "./ids.ts";
import { words } from "./match.ts";
import { files } from "./walk.ts";

/** One thing search can find, with the words of its title and of its text. */
export interface Entry {
  id: DocId;
  title: string;
  url: string;
  titleWords: Set<string>;
  textWords: Set<string>;
}

function entry(id: DocId, title: string, own: string, text = ""): Entry {
  const url = id.node
    ? nodeUrl(id.course, id.node)
    : `${BASE_URL}/url/RepositoryEntry/${id.course}`;
  return { id, title, url, titleWords: words(own), textWords: words(text) };
}

/** Everything search can find in ``course``, whose menu is ``menu``. */
export async function courseEntries(
  olat: OlatClient,
  course: Course,
  menu: TreeNode[],
): Promise<Entry[]> {
  const name = `${course.title} ${course.reference}`;
  const found = [entry({ course: course.key }, name, name)];
  for (const node of menu.filter((n) => n.depth > 0)) {
    found.push(...(await nodeEntries(olat, course, node)));
  }
  return found;
}

async function nodeEntries(olat: OlatClient, course: Course, node: TreeNode): Promise<Entry[]> {
  const doc = { course: course.key, node: node.id };
  const where = `(${course.title})`;
  if (node.type === "page") {
    const text = (await olat.readNode(course.key, node.id)).markdown;
    return [entry(doc, `${node.title} ${where}`, node.title, text)];
  }
  const found = [entry(doc, `${node.title} ${where}`, node.title)];
  if (node.type === "folder") {
    for (const path of await files(olat, course.key, node.id)) {
      found.push(entry({ ...doc, file: path }, `${path} in ${node.title} ${where}`, path));
    }
  } else if (node.type === "forum") {
    for (const t of await olat.forumThreads(course.key, node.id)) {
      const title = `${t.title} in ${node.title} ${where}`;
      found.push(entry({ ...doc, thread: t.index }, title, t.title));
    }
  }
  return found;
}
