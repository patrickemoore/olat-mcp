/** Course calls: the course list, finding a course, and the text of a node. */

import { COURSES_PATH, nodePath } from "../base.ts";
import { commandHtml } from "../commands.ts";
import { NotFoundError, OlatError, quoted } from "../errors.ts";
import { type FormEvent, parseEvent } from "../events.ts";
import type { OlatHttp } from "../http.ts";
import { type NodeContent, parseNodeContent } from "../parsing/content.ts";
import { BASE_URL } from "../safety.ts";
import { type Course, parseCourses } from "./parse.ts";

/** Courses on the user's list: active ones, plus finished ones if asked. */
export async function listCourses(http: OlatHttp, includeFinished = false): Promise<Course[]> {
  const { html } = await http.getPage(COURSES_PATH);
  const courses = parseCourses(html);
  if (includeFinished) {
    const commands = await http.postEvent(html, tabEvent(html, "Closed"));
    const seen = new Set(courses.map((c) => c.key));
    courses.push(...parseCourses(commandHtml(commands)).filter((c) => !seen.has(c.key)));
  }
  return courses;
}

/** Find a course by key, or by words that all appear in its title or reference. */
export async function findCourse(http: OlatHttp, query: string): Promise<Course> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = (await listCourses(http, true)).filter(
    (c) =>
      c.key === query.trim() ||
      words.every((w) => `${c.title} ${c.reference}`.toLowerCase().includes(w)),
  );
  const [hit] = hits;
  if (hits.length !== 1 || !hit) {
    const titles = hits.map((c) => c.title).join(", ");
    throw new NotFoundError(`${hits.length} courses match ${quoted(query)}: ${titles}`);
  }
  return hit;
}

/** Text of a course node as Markdown, with embedded single pages inlined. */
export async function readNode(http: OlatHttp, course: string, node: string): Promise<NodeContent> {
  const { path, html } = await http.getPage(nodePath(course, node));
  const content = parseNodeContent(html, BASE_URL + path);
  const parts = [content.markdown];
  for (const src of content.embedded.filter((s) => s.startsWith("/m/"))) {
    const resource = await http.getResource(src);
    if (resource.contentType.includes("html")) {
      const page = `<div id='o_main_center_content_inner'>${resource.text}</div>`;
      parts.push(parseNodeContent(page, resource.url).markdown);
    }
  }
  return { ...content, markdown: parts.filter(Boolean).join("\n\n") };
}

function tabEvent(html: string, tab: string): FormEvent {
  for (const match of html.matchAll(/o_ffXHREvent\([^)]*\)/g)) {
    const event = parseEvent(match[0]);
    if (event?.kind === "form" && event.params.tab === tab) {
      return event;
    }
  }
  throw new OlatError(`course list tab ${quoted(tab)} not found`);
}
