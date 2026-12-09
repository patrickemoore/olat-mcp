/**
 * The student's own olat-mcp instance, reached over HTTPS with their owner code.
 *
 * ``olat-mcp login --to URL`` hands a fresh session to the instance this way, so the laptop
 * needs no cloud credentials. The instance only accepts sessions; it never hands one back.
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** The instance answered 401: the owner code is wrong. */
export class WrongOwnerCodeError extends Error {
  override name = "WrongOwnerCodeError";
}

/** Normalise an instance URL: no query, fragment, trailing slash or ``/mcp``; https unless local. */
export function serviceUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    url = new URL("invalid:");
  }
  const local = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if (!url.hostname || (url.protocol !== "https:" && !local)) {
    throw new Error(`--to needs your instance's https:// URL, not ${JSON.stringify(raw)}`);
  }
  const path = url.pathname
    .replace(/\/+$/, "")
    .replace(/\/mcp$/, "")
    .replace(/\/+$/, "");
  return `${url.origin}${path}`;
}

/** Saves or deletes the session on the instance at ``url``; it cannot load it. */
export class RemoteSessionStore {
  readonly url: string;
  ownerCode: string;
  private readonly fetcher: typeof fetch;

  constructor(url: string, ownerCode: string, fetcher: typeof fetch) {
    this.url = url;
    this.ownerCode = ownerCode;
    this.fetcher = fetcher;
  }

  /** Send the session (as ``sessionToJson`` writes it), replacing the instance's. */
  async save(json: string): Promise<void> {
    await this.send("POST", "/session", json);
  }

  /** Make the instance delete its session. */
  async clear(): Promise<void> {
    await this.send("DELETE", "/session");
  }

  /** A short-lived link that marks this browser as the owner's, then opens Claude. */
  async pair(): Promise<string> {
    const response = await this.send("POST", "/pair");
    return String(((await response.json()) as { url: unknown }).url);
  }

  private async send(method: string, path: string, body?: string): Promise<Response> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.ownerCode}` };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    let response: Response;
    try {
      const init = { method, headers, signal: AbortSignal.timeout(30_000) };
      response = await this.fetcher(
        `${this.url}${path}`,
        body === undefined ? init : { ...init, body },
      );
    } catch (error) {
      throw new Error(`could not reach ${this.url}: ${String(error)}`);
    }
    check(response, method, path);
    return response;
  }
}

function check(response: Response, method: string, path: string): void {
  if (response.status === 401) {
    throw new WrongOwnerCodeError("the instance rejected the owner code.");
  }
  if (response.status === 429) {
    throw new Error("too many wrong owner codes; the instance is locked. Try again in 15 minutes.");
  }
  if (!response.ok) {
    throw new Error(`the instance answered HTTP ${response.status} to ${method} ${path}`);
  }
}
