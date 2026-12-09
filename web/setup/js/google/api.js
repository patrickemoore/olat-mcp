/** A small client for Google Cloud's REST APIs, with the student's OAuth token. */

export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {string} message
   */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** @typedef {{ name: string, done?: boolean, error?: { message: string }, response?: any, metadata?: any }} Operation */

export class Google {
  /**
   * @param {string} token OAuth access token
   * @param {typeof fetch} [fetcher]
   * @param {(ms: number) => Promise<void>} [sleep]
   */
  constructor(token, fetcher = globalThis.fetch.bind(globalThis), sleep = wait) {
    this.token = token;
    this.fetch = fetcher;
    this.sleep = sleep;
  }

  /**
   * Call ``url`` and return its JSON body.
   * @param {string} method
   * @param {string} url
   * @param {unknown} [body]
   * @returns {Promise<any>}
   */
  async call(method, url, body) {
    /** @type {Record<string, string>} */
    const headers = { Authorization: `Bearer ${this.token}` };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const init = { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
    const response = await this.fetch(url, init);
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    if (!response.ok) {
      throw new ApiError(response.status, data.error?.message ?? `HTTP ${response.status}`);
    }
    return data;
  }

  /**
   * Poll a long-running operation at ``base`` until it is done; return its response.
   * @param {string} base API root the operation name is relative to
   * @param {Operation} operation
   * @returns {Promise<any>}
   */
  async finish(base, operation) {
    let current = operation;
    for (let tries = 0; !current.done; tries++) {
      if (tries >= 120) {
        throw new Error(`Google is taking too long (${current.name}). Try again later.`);
      }
      await this.sleep(2000);
      current = await this.call("GET", `${base}/${current.name}`);
    }
    if (current.error) {
      throw new Error(current.error.message);
    }
    return current.response;
  }
}

/** @param {number} ms */
export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
