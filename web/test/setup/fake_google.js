/** A fake fetch that answers Google and GitHub API calls from a table of routes. */

import { Google } from "../../setup/js/google/api.js";

/** @typedef {{ status?: number, body?: unknown }} Reply */
/** @typedef {(body: any, url: string) => Reply} Handler */

export class FakeWeb {
  /** @param {Record<string, Handler | Reply>} routes keyed "METHOD url-prefix" */
  constructor(routes) {
    this.routes = routes;
    /** @type {{ method: string, url: string, body: any, headers: any }[]} */
    this.calls = [];
    this.fetch = this.answer.bind(this);
  }

  /**
   * @param {string | URL | Request} input
   * @param {RequestInit} [init]
   */
  async answer(input, init = {}) {
    const url = String(input);
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    this.calls.push({ method, url, body, headers: init.headers });
    const key = Object.keys(this.routes)
      .filter((k) => k.startsWith(`${method} `) && url.startsWith(k.slice(method.length + 1)))
      .sort((a, b) => b.length - a.length)[0];
    if (!key) {
      return new Response(JSON.stringify({ error: { message: `no route ${method} ${url}` } }), {
        status: 404,
      });
    }
    const route = /** @type {Handler | Reply} */ (this.routes[key]);
    const reply = typeof route === "function" ? route(body, url) : route;
    const text = reply.body === undefined ? "" : JSON.stringify(reply.body);
    return new Response(reply.status === 204 ? null : text, { status: reply.status ?? 200 });
  }

  /** @param {string} method @param {string} prefix */
  called(method, prefix) {
    return this.calls.filter((c) => c.method === method && c.url.startsWith(prefix));
  }

  google() {
    return new Google("token-1", this.fetch, async () => {});
  }
}

/** A reply that fails with ``status``. */
export function failure(/** @type {number} */ status, message = "nope") {
  return { status, body: { error: { message } } };
}
