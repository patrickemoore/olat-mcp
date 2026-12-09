/** What the fake site answers to the allow-listed UI events and to resource GETs. */
import { fixture } from "../../client/helpers.ts";
import {
  BASE,
  DOCUMENT_EVENT,
  DOWNLOADS,
  FILE_NAMES,
  FILES,
  ICAL_URL,
  PAGE_SRC,
  RSS_URL,
  THREAD_URL,
} from "./data.ts";
import { e2eFixture } from "./pages.ts";

/** The commands OLAT answers an event with, as JSON text. */
type Answer = (value: string) => string | null;

function commands(html = "", redirect?: string, extra: Record<string, string> = {}): string {
  const cmds: object[] = [{ cmd: 2, cda: { cps: [{ hfrag: html }, {}] } }];
  if (redirect) {
    cmds.push({ cmd: 5, cda: { rurl: redirect } });
  }
  return JSON.stringify({ cmds, ...extra });
}

const tab: Answer = (value) => {
  const pages: Record<string, () => string> = {
    My: () => fixture("courses.html"),
    Closed: () => e2eFixture("finished.html"),
  };
  const html = pages[value];
  return html ? commands(html()) : null;
};

const select: Answer = (row) => {
  const threads: Record<string, string> = { "0": "thread.html", "1": "e2e/study_group.html" };
  const name = threads[row];
  return name
    ? commands(fixture(name), undefined, { businessPath: `${THREAD_URL}${501 + Number(row)}` })
    : null;
};

const taid: Answer = (value) => {
  const tabs: Record<string, string> = {
    "1": "<p>No subscriptions.</p>",
    "2": `<p>Your feed:</p><pre>${RSS_URL}</pre>`,
  };
  const html = tabs[value];
  return html ? commands(html) : null;
};

const download =
  (rows: Record<string, string>): Answer =>
  (row) => {
    const target = rows[row];
    return target ? commands("", target) : null;
  };

/** ``target param`` -> the expected CSRF token and the answer to the parameter's value. */
export const EVENTS: Record<string, [string, Answer]> = {
  "/auth/1:2:3:ofo_100:fid/ tab": ["csrf-courses", tab],
  "/auth/1:2:5:ofo_300:fid/ select": ["csrf-forum", select],
  "/auth/7:1:2:2:1/ taid": ["csrf-noti", taid],
  [`${DOCUMENT_EVENT} cid`]: ["csrf-doc", download({ "run.download": "/m/dl-vocab/" })],
  ...Object.fromEntries(
    Object.entries(DOWNLOADS).map(([action, [csrf, rows]]) => [
      `${action} download`,
      [csrf, download(rows)],
    ]),
  ),
};

/** A mapper resource or token feed; these work without a session. */
export function resource(path: string): Response | null {
  const file = FILES[path];
  if (file !== undefined) {
    const headers: Record<string, string> = { "content-type": "application/octet-stream" };
    const name = FILE_NAMES[path];
    if (name !== undefined) {
      headers["content-disposition"] = `attachment; filename*=UTF-8''${name}`;
    }
    return new Response(file.slice(), { headers });
  }
  const texts: Record<string, [string, string]> = {
    [PAGE_SRC]: ["page.html", "text/html; charset=utf-8"],
    [RSS_URL.slice(BASE.length)]: ["feed.rss", "application/rss+xml"],
    [ICAL_URL.slice(BASE.length)]: ["feed.ics", "text/calendar"],
  };
  const text = texts[path];
  return text ? new Response(fixture(text[0]), { headers: { "content-type": text[1] } }) : null;
}
