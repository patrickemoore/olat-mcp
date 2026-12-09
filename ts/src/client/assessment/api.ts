/** Assessment calls: the steps and the result shown on an assessable node. */

import { nodePath } from "../base.ts";
import type { OlatHttp } from "../http.ts";
import { parseResult, parseSteps, type Result, type Step } from "./parse.ts";

/** Node types (see courses/menu.ts NODE_TYPES) that can carry deadlines or results. */
export const ASSESSABLE: ReadonlySet<string> = new Set([
  "task",
  "test",
  "self-test",
  "assessment",
  "survey",
]);

/** What an assessable node shows the student. */
export interface Assessment {
  steps: Step[];
  result: Result | null;
}

/** The task steps (with deadlines) and the performance summary of a node. */
export async function assessment(
  http: OlatHttp,
  course: string,
  node: string,
): Promise<Assessment> {
  const { html } = await http.getPage(nodePath(course, node));
  return { steps: parseSteps(html), result: parseResult(html) };
}
