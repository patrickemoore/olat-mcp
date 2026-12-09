/** Shared test helpers: fixture pages, a fake lms.uzh.ch, fake AJAX answers and a fake clock. */

import { readFileSync } from "node:fs";
import { OlatClient } from "../../src/client/client.ts";
import type { Clock } from "../../src/client/pacing.ts";
import {
  cookie,
  newSession,
  type SessionSource,
  type SessionState,
} from "../../src/client/session.ts";
import { FakeOlat } from "./fake-olat.ts";

export { commands, FakeOlat, reply } from "./fake-olat.ts";

export const BASE = "https://lms.uzh.ch";
export const LEAF = (id: string, icon: string, title: string): string =>
  `<li data-nodeid="${id}"><div><span class="o_tree_link"><a href="javascript:;">` +
  `<i class="o_icon o_icon-fw ${icon}"></i> <span class="o_tree_item">${title}</span>` +
  "</a></span></div></li>";
const PROJECT_CHILDREN = `<ul role="group">${LEAF("21", "o_sp_icon", "Overview")}${LEAF("22", "o_gta_icon", "Submission")}</ul>`;

export function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");
}

/** A course page with the menu (Project collapsed or expanded) and ``content``. */
export function coursePage(content = "", expanded = false): string {
  return fixture("tree_head.html")
    .replace("CONTENT", content)
    .replace("EXPANDED", expanded ? "true" : "false")
    .replace("CHILDREN", expanded ? PROJECT_CHILDREN : "");
}

/** A clock that only moves when slept on, and records each sleep. */
export function fakeClock(): Clock & { sleeps: number[] } {
  let now = 1000;
  const sleeps: number[] = [];
  const sleep = async (ms: number): Promise<void> => {
    sleeps.push(ms);
    now += ms;
  };
  return { sleeps, now: () => now, sleep };
}

/** A session source in memory, like the Python MemorySessionStore. */
export function memorySource(
  state: SessionState | null,
): SessionSource & { state: SessionState | null } {
  const source = {
    state,
    load: async () => source.state,
    save: async (fresh: SessionState): Promise<void> => {
      source.state = fresh;
    },
  };
  return source;
}

export const signedIn = (): SessionState => newSession([cookie("JSESSIONID", "abc")], "77");

/** A client on a fake OLAT with no pacing delay. */
export async function openClient() {
  const olat = new FakeOlat();
  const source = memorySource(signedIn());
  const client = await OlatClient.open(source, { fetch: olat.fetch, minIntervalMs: 0 });
  return { client, olat, source };
}
