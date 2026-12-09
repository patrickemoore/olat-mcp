/**
 * Stateless sealed values: encrypted, authenticated, expiring JSON.
 *
 * Codes and tokens carry their own claims, so the server needs no token database. The
 * ``kind`` claim stops a value issued for one step being replayed at another.
 */
import { randomToken } from "../crypto/base64.ts";
import { decrypt, encrypt } from "../crypto/cipher.ts";

export type Kind = "request" | "code" | "access" | "refresh" | "ticket" | "browser";
export type Claims = Record<string, unknown>;

/** Lifetime of each kind, in seconds. */
export const TTL: Record<Kind, number> = {
  request: 10 * 60,
  code: 5 * 60,
  access: 60 * 60,
  refresh: 30 * 24 * 60 * 60,
  ticket: 2 * 60,
  browser: 90 * 24 * 60 * 60,
};

/** Claims every sealed value carries besides its own. */
export interface SealClaims {
  kind: Kind;
  jti: string;
  exp: number;
}

export class Sealer {
  private readonly key: CryptoKey;
  readonly clock: () => number;

  /** Seal with ``key``; ``clock`` gives milliseconds, so tests can travel in time. */
  constructor(key: CryptoKey, clock: () => number = Date.now) {
    this.key = key;
    this.clock = clock;
  }

  /** The current time in whole seconds. */
  seconds(): number {
    return Math.floor(this.clock() / 1000);
  }

  /** A sealed value of ``kind`` that expires after ``TTL[kind]`` seconds. */
  seal(kind: Kind, claims: Claims): Promise<string> {
    const body = { ...claims, kind, jti: randomToken(16), exp: this.seconds() + TTL[kind] };
    return encrypt(this.key, JSON.stringify(body));
  }

  /** The claims, or null if ``value`` is forged, expired or of another kind. */
  async unseal(kind: Kind, value: string): Promise<(Claims & SealClaims) | null> {
    const text = await decrypt(this.key, value);
    if (text === null) {
      return null;
    }
    const body = JSON.parse(text) as Claims & SealClaims;
    return body.kind === kind && body.exp > this.seconds() ? body : null;
  }
}
