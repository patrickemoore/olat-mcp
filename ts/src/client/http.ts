/** Rate-limited, read-only HTTP access to lms.uzh.ch (one request at a time). */

import { eventRequest } from "./ajax.ts";
import { type AjaxCommands, parseCommands } from "./commands.ts";
import { OlatError } from "./errors.ts";
import type { UiEvent } from "./events.ts";
import { BASE_URL, checkSafeGet, checkSignedIn, pageHtml, reloadTarget } from "./safety.ts";
import type { SessionState } from "./session.ts";
import { type ClientOptions, Transport } from "./transport.ts";

const MAX_HOPS = 8;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/** A page after redirects: the path it was finally served from, and its HTML. */
export interface Page {
  path: string;
  html: string;
}

/** A mapper resource or feed, read in full. */
export interface Resource {
  url: string;
  contentType: string;
  text: string;
}

/** HTTP access for one session. */
export class OlatHttp {
  readonly #transport: Transport;

  constructor(state: SessionState, options: ClientOptions = {}) {
    this.#transport = new Transport(state, options);
  }

  /** The session including any cookies OLAT has refreshed since it was loaded. */
  get state(): SessionState {
    return this.#transport.state;
  }

  /** GET a business path, following redirects and OLAT's reload page. */
  getPage(path: string): Promise<Page> {
    return this.#transport.pacer.exclusive(() => this.#follow(path));
  }

  async #follow(path: string): Promise<Page> {
    const windowId = this.#transport.state.windowId;
    let url = path;
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      url = checkSafeGet(url);
      if (!url.includes("oow=")) {
        url += `${url.includes("?") ? "&" : "?"}oow=${windowId}`;
      }
      const response = await this.#transport.send({ method: "GET", path: url });
      const html = await response.text();
      const reload = reloadTarget(html);
      if (REDIRECTS.has(response.status) && response.headers.has("location")) {
        url = response.headers.get("location") ?? url;
      } else if (reload) {
        url = reload + windowId;
      } else {
        return { path: url, html: pageHtml(response.status, url, html) };
      }
    }
    throw new OlatError(`too many redirects for ${path}`);
  }

  /** GET a mapper resource or token feed and return it in full. */
  getResource(path: string): Promise<Resource> {
    return this.withResponse(path, async (response, url) => ({
      url,
      contentType: response.headers.get("content-type") ?? "",
      text: await response.text(),
    }));
  }

  /** Fire an allow-listed UI event from the HTML ``page``; return OLAT's AJAX commands. */
  postEvent(page: string, event: UiEvent): Promise<AjaxCommands> {
    const { action: path, data: form } = eventRequest(page, event);
    const headers = { "X-Requested-With": "XMLHttpRequest" };
    return this.#transport.pacer.exclusive(async () => {
      const answer = await this.#transport.send({ method: "POST", path, headers, form });
      const body = await answer.text();
      checkSignedIn(body);
      return parseCommands(body);
    });
  }

  /** GET a mapper resource and hand the response to ``read`` (to stream a download). */
  withResponse<T>(path: string, read: (response: Response, url: string) => Promise<T>): Promise<T> {
    return this.#transport.pacer.exclusive(async () => {
      const safe = checkSafeGet(path);
      const response = await this.#transport.send({ method: "GET", path: safe });
      if (response.status < 200 || response.status >= 300) {
        await response.body?.cancel();
        throw new OlatError(`OLAT answered HTTP ${response.status} for ${safe.split("?")[0]}`);
      }
      return read(response, BASE_URL + safe);
    });
  }
}
