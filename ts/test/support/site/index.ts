/**
 * A fake lms.uzh.ch for end-to-end tests: one fake student account behind a fetch function.
 *
 * ``requests`` lists every ``METHOD path`` (path unquoted) asked for; ``unexpected`` lists the
 * requests the real site would not have answered usefully (unknown paths, component GETs,
 * events off the allow-list or with a wrong CSRF token).
 */

import type { FetchFn } from "../../../src/client/index.ts";
import { fixture } from "../../client/helpers.ts";
import { EVENTS, resource } from "./answers.ts";
import { FRESH_COOKIE, SESSION_COOKIE } from "./data.ts";
import { page } from "./pages.ts";

const FORM_FIELDS = new Set(["_csrf", "dispatchuri", "dispatchevent"]);
const REFRESH = { "Set-Cookie": `JSESSIONID=${FRESH_COOKIE}; Path=/; Secure; HttpOnly` };
// lms.uzh.ch answers events posted without its page scripts with the commands in a tiny page.
const wrap = (commands: string) =>
  `<html><script>function invoke(){var r = ${commands};if (parent!=self){}}</script></html>`;

export class FakeSite {
  readonly requests: string[] = [];
  readonly unexpected: string[] = [];
  #expired = false;
  readonly #windows = new Set<string>();

  /** End the session: from now on every page is the signed-out start page. */
  expire(): void {
    this.#expired = true;
  }

  readonly fetch: FetchFn = async (url, init) => {
    const target = new URL(url);
    const method = init.method ?? "GET";
    const path = decodeURIComponent(target.pathname);
    this.requests.push(`${method} ${path}`);
    const response = this.#answer(method, target, path, init);
    if (response === null) {
      this.unexpected.push(`${method} ${path}`);
      return new Response("<html><body>Not found</body></html>", { status: 404 });
    }
    return response;
  };

  #answer(method: string, target: URL, path: string, init: RequestInit): Response | null {
    const found = method === "GET" ? resource(path) : null;
    if (found !== null) {
      return found;
    }
    if (!this.#signedIn(new Headers(init.headers))) {
      return new Response(fixture("signed_out.html"));
    }
    if (method === "POST") {
      return this.#event(path, new URLSearchParams(String(init.body)));
    }
    return this.#page(target, path);
  }

  #signedIn(headers: Headers): boolean {
    const cookies = new Map(
      (headers.get("cookie") ?? "").split(";").map((p) => p.trim().split("=") as [string, string]),
    );
    const id = cookies.get("JSESSIONID");
    return !this.#expired && (id === SESSION_COOKIE || id === FRESH_COOKIE);
  }

  #page(target: URL, path: string): Response | null {
    const html = page(path);
    if (html === null) {
      return null;
    }
    const window = target.searchParams.get("oow") ?? "";
    if (!this.#windows.has(window)) {
      // A window OLAT does not know yet: the reload page.
      if (window) {
        this.#windows.add(window);
      }
      return new Response(fixture("reload.html").replace("/auth/MyCoursesSite/0", target.pathname));
    }
    return new Response(html, { headers: REFRESH });
  }

  #event(target: string, form: URLSearchParams): Response | null {
    const params = [...form].filter(([key]) => !FORM_FIELDS.has(key));
    const [only] = params;
    const [csrf, answer] = (only && EVENTS[`${target} ${only[0]}`]) || ["", null];
    if (params.length !== 1 || !only || !answer || form.get("_csrf") !== csrf) {
      return null;
    }
    const commands = answer(only[1]);
    return commands === null ? null : new Response(wrap(commands));
  }
}
