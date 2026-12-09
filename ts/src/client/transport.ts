/** Sending one request to lms.uzh.ch with the session's cookies, paced. */

import { cookieHeader, storeCookies } from "./cookies.ts";
import { type Clock, Pacer, systemClock } from "./pacing.ts";
import { BASE_URL } from "./safety.ts";
import type { SessionState } from "./session.ts";

export const USER_AGENT = "olat-mcp/0.1 (read-only; +https://github.com/patrickemoore/olat-mcp)";
const TIMEOUT_MS = 120_000;

/** The ``fetch`` the client uses; tests pass a fake one. */
export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

/** How the client talks to OLAT; every field has a sensible default. */
export interface ClientOptions {
  /** The fetch function (default: the global one). */
  fetch?: FetchFn;
  /** The clock used to pace requests (default: the system clock). */
  clock?: Clock;
  /** The least time between two requests, in milliseconds (default 500). */
  minIntervalMs?: number;
}

/** A request to send: method, path on lms.uzh.ch, and optionally headers and a form body. */
export interface Outgoing {
  method: "GET" | "POST";
  path: string;
  headers?: Record<string, string>;
  form?: Record<string, string>;
}

/** Sends requests one at a time for one session and keeps its cookies up to date. */
export class Transport {
  readonly #state: SessionState;
  readonly #fetch: FetchFn;
  readonly pacer: Pacer;

  constructor(state: SessionState, options: ClientOptions = {}) {
    this.#state = { ...state, cookies: [...state.cookies] };
    this.#fetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.pacer = new Pacer(options.clock ?? systemClock, options.minIntervalMs ?? 500);
  }

  /** The session including any cookies OLAT has refreshed since it was loaded. */
  get state(): SessionState {
    return { ...this.#state, cookies: [...this.#state.cookies] };
  }

  /** Send ``request`` once the pacer allows it; redirects are returned, not followed. */
  async send(request: Outgoing): Promise<Response> {
    await this.pacer.wait();
    const url = new URL(request.path, BASE_URL);
    const headers = new Headers({
      "User-Agent": USER_AGENT,
      "Accept-Language": "en",
      ...request.headers,
    });
    const cookie = cookieHeader(this.#state.cookies, url.pathname);
    if (cookie) {
      headers.set("Cookie", cookie);
    }
    const response = await this.#fetch(url.href, {
      method: request.method,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(request.form ? { body: new URLSearchParams(request.form) } : {}),
    });
    storeCookies(this.#state.cookies, response.headers, url.pathname, Date.now());
    return response;
  }
}
