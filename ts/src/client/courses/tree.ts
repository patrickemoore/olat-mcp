/** The full course menu, with collapsed branches opened. */

import { nodePath } from "../base.ts";
import { NotFoundError } from "../errors.ts";
import type { OlatHttp } from "../http.ts";
import { parseTree, type TreeNode } from "./parse.ts";

/** The full course menu. Opens each collapsed structure node once to see inside. */
export async function courseTree(http: OlatHttp, course: string): Promise<TreeNode[]> {
  const { html } = await http.getPage(`/auth/RepositoryEntry/${course}`);
  const nodes = parseTree(html);
  if (!nodes.length) {
    throw new NotFoundError(`course ${course} not found or not accessible`);
  }
  for (let next = nodes.find(isCollapsedIn(nodes)); next; next = nodes.find(isCollapsedIn(nodes))) {
    const page = await http.getPage(nodePath(course, next.id));
    mergeChildren(nodes, parseTree(page.html), next.id);
  }
  return nodes;
}

function isCollapsedIn(nodes: TreeNode[]): (node: TreeNode) => boolean {
  return (node) => node.hasChildren && !nodes.some((n) => n.parentId === node.id);
}

/** Insert the children of ``parent`` from ``fresh`` right after it in ``nodes``. */
function mergeChildren(nodes: TreeNode[], fresh: TreeNode[], parent: string): void {
  const known = new Set(nodes.map((n) => n.id));
  const index = nodes.findIndex((n) => n.id === parent);
  const children = fresh.filter((n) => n.parentId === parent && !known.has(n.id));
  const parentNode = nodes[index];
  if (!children.length && parentNode) {
    // Nothing new to show: stop trying to expand it.
    nodes[index] = { ...parentNode, hasChildren: false };
  }
  nodes.splice(index + 1, 0, ...children);
}
