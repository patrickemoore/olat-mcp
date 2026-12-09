/** Reading OLAT's AJAX command answers. */

import { OlatError } from "./errors.ts";
import { jsonObjectAt } from "./json.ts";

const REDRAW = 2; // OLAT's AJAX command codes
const REDIRECT = 5;
const WRAPPED = /var r\s*=\s*/; // commands inside an HTML page: ``invoke(){var r = {...}``

/** OLAT's answer to an event: a list of commands, plus a few fields such as businessPath. */
export type AjaxCommands = Record<string, unknown>;

function commands(answer: AjaxCommands): Record<string, unknown>[] {
  const list = answer.cmds;
  return Array.isArray(list) ? list.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function cda(cmd: Record<string, unknown>): Record<string, unknown> {
  return isRecord(cmd.cda) ? cmd.cda : {};
}

/** Join the HTML fragments of all redraw commands in an AJAX response. */
export function commandHtml(answer: AjaxCommands): string {
  return commands(answer)
    .filter((cmd) => cmd.cmd === REDRAW)
    .flatMap((cmd) => (Array.isArray(cda(cmd).cps) ? (cda(cmd).cps as unknown[]) : []))
    .map((part) => (isRecord(part) && part.hfrag ? String(part.hfrag) : ""))
    .join("\n");
}

/** The redirect target of an AJAX response (used for downloads), if any. */
export function commandRedirect(answer: AjaxCommands): string | null {
  const found = commands(answer).find((cmd) => cmd.cmd === REDIRECT && cda(cmd).rurl);
  return found ? String(cda(found).rurl) : null;
}

/**
 * OLAT's AJAX commands from an event answer: plain JSON, or wrapped in a small HTML page.
 *
 * lms.uzh.ch answers events from outside its own page scripts with the wrapped form.
 */
export function parseCommands(body: string): AjaxCommands {
  const start = commandsStart(body);
  const found = start === null ? null : jsonObjectAt(body, start);
  if (!found) {
    throw new OlatError("OLAT did not answer the event with AJAX commands");
  }
  return found;
}

function commandsStart(body: string): number | null {
  const stripped = body.trimStart();
  if (stripped.startsWith("{")) {
    return body.length - stripped.length;
  }
  const wrapped = WRAPPED.exec(body);
  return wrapped ? wrapped.index + wrapped[0].length : null;
}
