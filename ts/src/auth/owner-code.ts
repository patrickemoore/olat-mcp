/**
 * The owner code: the one secret that makes someone the owner of this instance.
 *
 * It is configured (OLAT_MCP_OWNER_CODE), or, on a fresh Worker with none configured,
 * claimed once: the first ``POST /claim`` generates a code, keeps only its SHA-256 hash in
 * the store and hands the code to the caller. Until then no code is accepted. Whoever claims
 * first owns the instance, so the setup claims it right after deploying.
 */
import { randomToken, toBase64Url } from "../crypto/base64.ts";
import { sameSecret, sha256 } from "../crypto/compare.ts";
import type { Store } from "../storage/store.ts";

/** Long enough that ten guesses per 15 minutes never find it. */
export const MIN_OWNER_CODE = 20;
export const OWNER_HASH_KEY = "owner:hash";

export class OwnerCode {
  private readonly store: Store;
  private readonly configured: string | undefined;

  /** Use ``configured`` if given, else the claimed code's hash in ``store``. */
  constructor(store: Store, configured?: string) {
    this.store = store;
    this.configured = configured;
    if (configured !== undefined && configured.length < MIN_OWNER_CODE) {
      throw new Error(`the owner code must be at least ${MIN_OWNER_CODE} characters`);
    }
  }

  /** Whether ``given`` is the owner code, compared in constant time. */
  async matches(given: string): Promise<boolean> {
    if (this.configured !== undefined) {
      return sameSecret(given, this.configured);
    }
    const hash = await this.store.get(OWNER_HASH_KEY);
    return hash !== null && sameSecret(toBase64Url(await sha256(given)), hash);
  }

  /** A new owner code if none is configured or claimed yet, else null. */
  async claim(): Promise<string | null> {
    if (this.configured !== undefined || (await this.store.get(OWNER_HASH_KEY)) !== null) {
      return null;
    }
    const code = randomToken(24);
    await this.store.put(OWNER_HASH_KEY, toBase64Url(await sha256(code)));
    return code;
  }
}
