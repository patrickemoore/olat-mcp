/** Walks the user's courses for task, test and assessment nodes and reads each one. */
import {
  ASSESSABLE,
  type Assessment,
  nodeUrl,
  type OlatClient,
  type TreeNode,
} from "../client/index.ts";
import { courseKey } from "./session.ts";

/** One assessable node and what it shows. */
export interface Found {
  course: string;
  node: TreeNode;
  url: string;
  assessment: Assessment;
}

/** The keys of ``course``, or of all active courses if it is empty. */
export async function courseKeys(olat: OlatClient, course: string | null): Promise<string[]> {
  return course ? [await courseKey(olat, course)] : (await olat.listCourses()).map((c) => c.key);
}

/** Every assessable node of ``course``, or of all active courses if it is empty. */
export async function assessments(olat: OlatClient, course: string | null): Promise<Found[]> {
  const found: Found[] = [];
  for (const key of await courseKeys(olat, course)) {
    const tree = await olat.courseTree(key);
    const title = tree[0]?.title ?? key;
    for (const node of tree.filter((n) => ASSESSABLE.has(n.type))) {
      const assessment = await olat.assessment(key, node.id);
      found.push({ course: title, node, url: nodeUrl(key, node.id), assessment });
    }
  }
  return found;
}
