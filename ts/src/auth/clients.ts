/**
 * OAuth clients registered through dynamic client registration, kept in the store.
 *
 * Clients must survive restarts, because Claude registers once and keeps its client id.
 * Public clients hold nothing secret; a client with a secret is stored encrypted.
 */
import { decrypt, encrypt } from "../crypto/cipher.ts";
import type { Store } from "../storage/store.ts";

/** A registered client, as RFC 7591 describes it; unknown metadata is kept as sent. */
export interface ClientInfo {
  client_id: string;
  client_secret?: string;
  client_id_issued_at?: number;
  redirect_uris: string[];
  token_endpoint_auth_method: string;
  grant_types: string[];
  response_types: string[];
  client_name?: string;
  scope?: string;
  [extra: string]: unknown;
}

/** Client ids come from requests; anything else could address another key. */
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
/** Registration is open to anyone, so cap it: each one is a store write and a cache entry. */
export const MAX_REGISTRATIONS = 20;
export const REGISTRATION_WINDOW = 60 * 60;
export const RECENT_KEY = "clients:recent";
export const BUSY = "too many new clients; try again later";

/** Raised when registration is refused. */
export class RegistrationError extends Error {}

export class ClientRegistry {
  private readonly cache = new Map<string, ClientInfo>();

  private readonly store: Store;
  private readonly key: CryptoKey;
  private readonly clock: () => number;

  /** Store in ``store``; encrypt clients that have a secret with ``key``. */
  constructor(store: Store, key: CryptoKey, clock: () => number = Date.now) {
    this.store = store;
    this.key = key;
    this.clock = clock;
  }

  /** The client, or null if unknown or stored under an older key. */
  async get(clientId: string): Promise<ClientInfo | null> {
    const cached = this.cache.get(clientId);
    if (cached !== undefined || !SAFE_ID.test(clientId)) {
      return cached ?? null;
    }
    const text = await this.store.get(`client:${clientId}`);
    const client = text === null ? null : await this.decode(text);
    if (client !== null) {
      this.cache.set(clientId, client);
    }
    return client;
  }

  /** Store ``client`` under its id, replacing any earlier registration. */
  async register(client: ClientInfo): Promise<void> {
    if (!SAFE_ID.test(client.client_id)) {
      throw new Error("client_id must be a short URL-safe string");
    }
    await this.throttle();
    const text = JSON.stringify(client);
    const data = client.client_secret
      ? { ciphertext: await encrypt(this.key, text) }
      : { json: text };
    await this.store.put(`client:${client.client_id}`, JSON.stringify(data));
    this.cache.set(client.client_id, client);
  }

  private async throttle(): Promise<void> {
    const now = this.clock() / 1000;
    const stored = await this.store.get(RECENT_KEY);
    const recent = (JSON.parse(stored ?? "[]") as number[]).filter(
      (t) => now - t < REGISTRATION_WINDOW,
    );
    if (recent.length >= MAX_REGISTRATIONS) {
      throw new RegistrationError(BUSY);
    }
    await this.store.put(RECENT_KEY, JSON.stringify([...recent, now]), {
      ttlSeconds: REGISTRATION_WINDOW,
    });
  }

  private async decode(text: string): Promise<ClientInfo | null> {
    const data = JSON.parse(text) as { json?: string; ciphertext?: string };
    const plain = data.json ?? (await decrypt(this.key, data.ciphertext ?? ""));
    return plain === null ? null : (JSON.parse(plain) as ClientInfo);
  }
}
