/**
 * What the tools keep between calls of one instance: the OLAT session with its one-call-at-a-
 * time queue, course menus, the search index, file texts and the news feed URL.
 */
import type { ClientOptions, SessionSource } from "../client/index.ts";
import type { SeenStore } from "../storage/seen.ts";
import { TtlCache } from "./cache.ts";
import type { Entry } from "./research/index.ts";
import { MenuCache } from "./research/menus.ts";
import { MemoryTextCache, type TextCache } from "./research/text-cache.ts";
import { FileTexts } from "./research/texts.ts";
import { OlatSession } from "./session.ts";

/** Building a course's index takes one request per page, folder and forum; keep it a while. */
export const INDEX_TTL_MS = 30 * 60_000;

/** What the tools need from the host. */
export interface ServerDeps {
  /** The stored OLAT session (load, and save with refreshed cookies). */
  session: SessionSource;
  /** First-seen dates for the changes tool. */
  seen: SeenStore;
  /** Public URL of the instance, without a trailing slash. */
  baseUrl: string;
  now(): Date;
  /** How the client talks to OLAT (tests pass a fake fetch). */
  olat?: ClientOptions | undefined;
  /** PDF pages read_file reads per part (default 2, for the Workers CPU limit). */
  pdfPages?: number | undefined;
  /** Where file texts are kept between calls (default: memory). */
  texts?: TextCache | undefined;
}

/** The state the tools share. */
export interface Runtime {
  session: OlatSession;
  seen: SeenStore;
  now(): Date;
  menus: MenuCache;
  texts: FileTexts;
  index: TtlCache<string, Entry[]>;
  /** The personal news feed URL, looked up once. */
  feed: { url?: string };
}

const runtimes = new WeakMap<ServerDeps, Runtime>();

/** The shared state for ``deps``, built on first use. */
export function runtimeFor(deps: ServerDeps): Runtime {
  let runtime = runtimes.get(deps);
  if (runtime === undefined) {
    runtime = {
      session: new OlatSession(deps.session, deps.olat),
      seen: deps.seen,
      now: () => deps.now(),
      menus: new MenuCache(),
      texts: new FileTexts(deps.texts ?? new MemoryTextCache(), deps.pdfPages),
      index: new TtlCache(INDEX_TTL_MS),
      feed: {},
    };
    runtimes.set(deps, runtime);
  }
  return runtime;
}
