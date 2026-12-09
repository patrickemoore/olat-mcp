/**
 * A :class:`Store` in one Firestore collection, over the REST API with plain fetch.
 *
 * Each key is one document with a ``value`` and an optional ``expires`` time. Expired
 * documents read as missing; a Firestore TTL policy on ``expires`` may delete them later.
 */
import type { PutOptions, Store } from "./store.ts";

/** Returns an OAuth access token for Google APIs. */
export type TokenProvider = () => Promise<string>;

export interface FirestoreOptions {
  project: string;
  token: TokenProvider;
  collection?: string;
  /** The REST API's root; a Firestore emulator's instead of Google's. */
  api?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export const API = "https://firestore.googleapis.com/v1";
export const COLLECTION = "olat-mcp-store";

interface Document {
  fields?: { value?: { stringValue?: string }; expires?: { timestampValue?: string } };
}

export class FirestoreStore implements Store {
  private readonly base: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private readonly opts: FirestoreOptions;

  constructor(opts: FirestoreOptions) {
    this.opts = opts;
    const collection = opts.collection ?? COLLECTION;
    this.base = `${opts.api ?? API}/projects/${opts.project}/databases/(default)/documents/${collection}`;
    // Called as a plain function: Workers refuse fetch called as a method of another object.
    this.fetch = opts.fetch ?? ((input, init) => fetch(input, init));
    this.now = opts.now ?? Date.now;
  }

  async get(key: string): Promise<string | null> {
    const response = await this.call("GET", key);
    if (response.status === 404) {
      return null;
    }
    const fields = ((await response.json()) as Document).fields;
    const expires = fields?.expires?.timestampValue;
    if (expires !== undefined && Date.parse(expires) <= this.now()) {
      return null;
    }
    return fields?.value?.stringValue ?? null;
  }

  async put(key: string, value: string, opts: PutOptions = {}): Promise<void> {
    const fields: Record<string, unknown> = { value: { stringValue: value } };
    if (opts.ttlSeconds !== undefined) {
      const expires = new Date(this.now() + opts.ttlSeconds * 1000).toISOString();
      fields.expires = { timestampValue: expires };
    }
    await this.call("PATCH", key, JSON.stringify({ fields }));
  }

  async delete(key: string): Promise<void> {
    await this.call("DELETE", key);
  }

  private async call(method: string, key: string, body?: string): Promise<Response> {
    // Document ids may not contain a slash; encoding twice keeps it out of the path.
    const url = `${this.base}/${encodeURIComponent(encodeURIComponent(key))}`;
    const headers = { Authorization: `Bearer ${await this.opts.token()}` };
    const init: RequestInit = body === undefined ? { method, headers } : { method, headers, body };
    const response = await this.fetch(url, init);
    if (!response.ok && response.status !== 404) {
      throw new Error(`Firestore answered HTTP ${response.status} to ${method}`);
    }
    return response;
  }
}
