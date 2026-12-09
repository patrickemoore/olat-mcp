/** Parsers for the course list and the course menu. */

import type { HTMLElement } from "node-html-parser";
import { parseHtml, tagOf, text } from "../parsing/html.ts";
import { label, nodeType } from "./menu.ts";

const COURSE_KEY = /\/RepositoryEntry\/(\d+)/;

/** A course on the user's course list. */
export interface Course {
  key: string;
  title: string;
  reference: string;
  semester: string;
}

/** One entry of a course menu. */
export interface TreeNode {
  id: string;
  title: string;
  type: string;
  depth: number;
  parentId: string | null;
  hasChildren: boolean;
}

/** Parse the course list (``/auth/MyCoursesSite/0`` or a tab of it). */
export function parseCourses(html: string): Course[] {
  const courses: Course[] = [];
  for (const item of parseHtml(html).querySelectorAll(".o_repo_entry_list_item")) {
    const link = item.querySelector("h3 a[href*='RepositoryEntry']");
    const match = COURSE_KEY.exec(link?.getAttribute("href") ?? "");
    if (link && match) {
      courses.push({
        key: match[1] ?? "",
        title: text(link),
        reference: text(item.querySelector(".o_external_ref")),
        semester: text(item.querySelector(".o_lifecycle")),
      });
    }
  }
  return courses;
}

/** Parse the course menu. Collapsed branches only show once a node in them is opened. */
export function parseTree(html: string): TreeNode[] {
  return parseHtml(html).querySelectorAll(".o_tree li[data-nodeid]").map(treeNode);
}

function treeNode(li: HTMLElement): TreeNode {
  const div = li.childNodes.find((child) => tagOf(child) === "div") as HTMLElement | undefined;
  const link = div?.querySelector(".o_tree_link a");
  const ancestors = nodeAncestors(li);
  return {
    id: li.getAttribute("data-nodeid") ?? "",
    title: label(link),
    type: nodeType(link?.querySelector("i.o_icon")),
    depth: ancestors.length,
    parentId: ancestors[0]?.getAttribute("data-nodeid") ?? null,
    hasChildren: li.hasAttribute("aria-expanded"),
  };
}

function nodeAncestors(li: HTMLElement): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let node = li.parentNode; node; node = node.parentNode) {
    if (tagOf(node) === "li" && node.hasAttribute("data-nodeid")) {
      found.push(node);
    }
  }
  return found;
}
