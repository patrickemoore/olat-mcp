/** What a course menu entry is called and what kind of node it is. */

import type { HTMLElement } from "node-html-parser";
import { text } from "../parsing/html.ts";

/** Course menu icon classes are o_<code>_icon; these are the common node types. */
export const NODE_TYPES: Readonly<Record<string, string>> = {
  CourseModule: "course",
  st: "structure",
  sp: "page",
  bc: "folder",
  fo: "forum",
  blog: "blog",
  info: "info",
  infomsg: "info",
  co: "contact",
  tu: "external",
  ll: "links",
  cal: "calendar",
  gta: "task",
  ta: "task",
  iqtest: "test",
  iqself: "self-test",
  iqsurv: "survey",
  survey: "survey",
  en: "enrolment",
  ms: "assessment",
  wiki: "wiki",
  podcast: "podcast",
  video: "video",
  livestream: "video",
  document: "document",
  cp: "content-package",
  scorm: "scorm",
};
const ICON = /(?<!\S)o_(\w+?)_icon(?!\S)/g;

/** The node type from its menu icon; document nodes show their file type's icon. */
export function nodeType(icon: HTMLElement | null | undefined): string {
  const classes = icon?.getAttribute("class") ?? "";
  const codes = [...classes.matchAll(ICON)].map((match) => match[1] ?? "");
  const known = codes.find((code) => Object.hasOwn(NODE_TYPES, code));
  if (known !== undefined) {
    return NODE_TYPES[known] ?? "";
  }
  return classes.includes("o_filetype_") ? "document" : "";
}

/**
 * The menu label; its ``title`` attribute only when the label is cut short.
 *
 * The attribute often holds the node's description ("Noteworthy information" for "News").
 */
export function label(link: HTMLElement | null | undefined): string {
  if (!link) {
    return "";
  }
  const shown = text(link.querySelector(".o_tree_item") ?? link);
  const full = link.getAttribute("title") ?? "";
  return full && (!shown || shown.endsWith("...") || shown.endsWith("…")) ? full : shown;
}
