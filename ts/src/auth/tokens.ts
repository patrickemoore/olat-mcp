/** Authorization codes and tokens as sealed values, plus the record of used ones. */
import type { Store } from "../storage/store.ts";
import { type Claims, type Kind, type SealClaims, type Sealer, TTL } from "./seal.ts";

/** What a code or token grants. */
export interface Grant extends SealClaims {
  client_id: string;
  scopes: string[];
  resource: string | null;
  redirect_uri?: string;
  redirect_uri_provided_explicitly?: boolean;
  code_challenge?: string;
}

/** The token endpoint's answer (RFC 6749 section 5.1). */
export interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope?: string;
}

/**
 * Issues and opens codes and tokens.
 *
 * Codes are single use and refresh tokens rotate, so their ids are remembered in the store
 * until they expire. On Workers KV a used value may still open elsewhere for up to a minute;
 * only someone who already holds it could replay it in that time.
 */
export class TokenMint {
  readonly sealer: Sealer;
  private readonly store: Store;

  constructor(sealer: Sealer, store: Store) {
    this.sealer = sealer;
    this.store = store;
  }

  /** Turn an approved authorization request into a code. */
  issueCode(pending: Claims): Promise<string> {
    return this.sealer.seal("code", pending);
  }

  /** Open ``value`` if it is fresh, unused and, when ``clientId`` is given, issued to it. */
  async open(kind: Kind, value: string, clientId?: string): Promise<Grant | null> {
    const claims = (await this.sealer.unseal(kind, value)) as Grant | null;
    if (claims === null || (await this.store.get(`used:${claims.jti}`)) !== null) {
      return null;
    }
    return clientId === undefined || claims.client_id === clientId ? claims : null;
  }

  /** Mark ``value`` used; false if it was already used or does not open. */
  async consume(kind: Kind, value: string): Promise<boolean> {
    const claims = await this.open(kind, value);
    if (claims === null) {
      return false;
    }
    const ttl = Math.max(1, claims.exp - this.sealer.seconds());
    await this.store.put(`used:${claims.jti}`, "1", { ttlSeconds: ttl });
    return true;
  }

  /** A fresh access token and a fresh refresh token. */
  async issueTokens(clientId: string, scopes: string[], resource: string | null) {
    const grant = { client_id: clientId, scopes, resource };
    const response: TokenResponse = {
      access_token: await this.sealer.seal("access", grant),
      token_type: "Bearer",
      expires_in: TTL.access,
      refresh_token: await this.sealer.seal("refresh", grant),
    };
    if (scopes.length > 0) {
      response.scope = scopes.join(" ");
    }
    return response;
  }
}
