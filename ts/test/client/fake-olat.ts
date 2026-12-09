/** A fake lms.uzh.ch for tests, and the answers it gives. */

import type { FetchFn } from "../../src/client/transport.ts";

export type Reply = () => Response;

/** A reply with ``body``, status 200 unless given. */
export function reply(body: BodyInit | null, init: ResponseInit = {}): Reply {
  return () => new Response(body, init);
}

/** An OLAT AJAX answer that redraws ``html`` and optionally redirects. */
export function commands(html = "", redirect?: string, extra: Record<string, string> = {}): Reply {
  const cmds: object[] = [{ cmd: 2, cda: { cps: [{ hfrag: html }, {}] } }];
  if (redirect) {
    cmds.push({ cmd: 5, cda: { rurl: redirect } });
  }
  return reply(JSON.stringify({ cmds, ...extra }));
}

export interface Call {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
}

/** A fake lms.uzh.ch: replies by method and path, and remembers every request. */
export class FakeOlat {
  readonly calls: Call[] = [];
  readonly #routes = new Map<string, Reply[]>();

  /** Answer ``method path`` with ``replies`` in turn, repeating the last one. */
  on(method: string, path: string, ...replies: Reply[]): this {
    this.#routes.set(`${method} ${path}`, replies);
    return this;
  }

  /** The requests made to ``method path``. */
  to(method: string, path: string): Call[] {
    return this.calls.filter((c) => c.method === method && c.url.pathname === path);
  }

  readonly fetch: FetchFn = async (url, init) => {
    const call = {
      method: init.method ?? "GET",
      url: new URL(url),
      headers: new Headers(init.headers),
      body: init.body ? String(init.body) : "",
    };
    this.calls.push(call);
    const replies = this.#routes.get(`${call.method} ${call.url.pathname}`);
    const next = replies && (replies.length > 1 ? replies.shift() : replies[0]);
    if (!next) {
      throw new Error(`unexpected request ${call.method} ${url}`);
    }
    return next();
  };
}
