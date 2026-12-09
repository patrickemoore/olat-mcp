/** Parsers for an assessable node's page: its process steps and its performance summary. */

import type { HTMLElement } from "node-html-parser";
import { parseDate } from "../parsing/dates.ts";
import { joinedText, parseHtml, text } from "../parsing/html.ts";

const MAIN = "#o_main_center_content_inner";

/** One step of a task, such as "Task submission", with its deadline if it has one. */
export interface Step {
  title: string;
  status: string;
  dueText: string;
  due: Date | null;
  note: string;
}

/** The performance summary: status label, each figure by its title, and comments. */
export interface Result {
  status: string;
  fields: Record<string, string>;
  comment: string;
}

/** The steps of a task node, in order. Empty for nodes without a process. */
export function parseSteps(html: string): Step[] {
  return parseHtml(html).querySelectorAll(`${MAIN} .o_process .o_step`).map(step);
}

function step(node: HTMLElement): Step {
  const metas = node.querySelectorAll(".o_header .o_meta");
  const due = metas.find(isDue);
  return {
    title: text(node.querySelector(".o_header .o_title")),
    status: text(node.querySelector(".o_header .o_process_status_badge")),
    dueText: text(due),
    due: due ? parseDate(text(due)) : null,
    note: metas
      .filter((m) => !isDue(m))
      .map(text)
      .join(" "),
  };
}

function isDue(meta: HTMLElement): boolean {
  return (meta.getAttribute("id") ?? "").endsWith("_duedate");
}

/** The node's performance summary, or null if OLAT shows none. */
export function parseResult(html: string): Result | null {
  const main = parseHtml(html).querySelector(MAIN);
  const summary = main?.querySelector(".o_assessment_preformance_summary");
  if (!(main && summary)) {
    return null;
  }
  const fields = Object.fromEntries(
    summary
      .querySelectorAll(".o_widget")
      .map((w) => [
        text(w.querySelector(".o_widget_title")),
        text(w.querySelector(".o_widget_main")),
      ]),
  );
  const comments = main
    .querySelectorAll(".o_comment .panel-body")
    .map((c) => joinedText(c, "\n", true));
  return {
    status: text(summary.querySelector(".o_aps_status")),
    fields,
    comment: comments.join("\n\n"),
  };
}
