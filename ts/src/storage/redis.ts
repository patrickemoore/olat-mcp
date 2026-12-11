/** A :class:`Store` in Upstash Redis, spoken to over its REST API with plain fetch. */
import type { PutOptions, Store } from "./store.ts";

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

interface Reply {
  result?: unknown;
  error?: string;
}

/**
 * Upstash Redis through its REST endpoint: one POST per command, the command as a JSON array.
 * Free databases allow 500,000 commands a month, far above one student's use.
 */
export class RedisStore implements Store {
  readonly #url: string;
  readonly #token: string;
  readonly #fetch: Fetch;

  constructor(url: string, token: string, fetcher: Fetch = (input, init) => fetch(input, init)) {
    this.#url = url.replace(/\/+$/, "");
    this.#token = token;
    this.#fetch = fetcher;
  }

  async get(key: string): Promise<string | null> {
    const result = await this.#call(["GET", key]);
    return typeof result === "string" ? result : null;
  }

  async put(key: string, value: string, opts: PutOptions = {}): Promise<void> {
    const ttl =
      opts.ttlSeconds === undefined ? [] : ["EX", String(Math.max(1, Math.ceil(opts.ttlSeconds)))];
    await this.#call(["SET", key, value, ...ttl]);
  }

  async delete(key: string): Promise<void> {
    await this.#call(["DEL", key]);
  }

  async #call(command: string[]): Promise<unknown> {
    const response = await this.#fetch(this.#url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.#token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
    });
    const reply = (await response.json().catch(() => ({}))) as Reply;
    if (!response.ok || reply.error !== undefined) {
      throw new Error(`Redis ${command[0]} failed: ${reply.error ?? `HTTP ${response.status}`}`);
    }
    return reply.result ?? null;
  }
}
