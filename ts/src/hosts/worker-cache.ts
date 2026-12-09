/**
 * File texts in the Workers Cache API, so reading on in a long file can skip the download
 * and the extraction on the next request. Entries live in the data centre that served the
 * request and expire after ten minutes; keys are hashed, so no file name appears in them.
 */
import type { TextCache } from "../server/research/text-cache.ts";
import { TEXT_TTL_MS } from "../server/research/text-cache.ts";

const PREFIX = "https://olat-mcp.invalid/texts/";

/** The Worker's default cache; looked up on use, as only the Workers runtime has it. */
export const defaultCache = (): Cache => (caches as unknown as { default: Cache }).default;

/** A {@link TextCache} on a Workers ``Cache``. */
export class CacheApiTexts implements TextCache {
  readonly #cache: () => Cache;

  constructor(cache: () => Cache = defaultCache) {
    this.#cache = cache;
  }

  async get(key: string): Promise<string | null> {
    const response = await this.#cache().match(await url(key));
    return response === undefined ? null : response.text();
  }

  async put(key: string, value: string): Promise<void> {
    const headers = { "Cache-Control": `max-age=${TEXT_TTL_MS / 1000}` };
    await this.#cache().put(await url(key), new Response(value, { headers }));
  }
}

async function url(key: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return PREFIX + hex;
}
