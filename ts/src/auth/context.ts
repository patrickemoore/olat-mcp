/** Everything the auth routes share, built once per instance from its settings. */
import { deriveKeys, masterSecret } from "../crypto/keys.ts";
import { SessionStore } from "../storage/session.ts";
import type { SessionState } from "../storage/session-state.ts";
import type { Store } from "../storage/store.ts";
import { OwnerCheck } from "./check.ts";
import { ClientRegistry } from "./clients.ts";
import { OwnerCode } from "./owner-code.ts";
import { Sealer } from "./seal.ts";
import { TokenMint } from "./tokens.ts";

/** Checks a pushed session with OLAT; returns it with refreshed cookies, or throws. */
export type Verifier = (state: SessionState) => Promise<SessionState>;

export interface AuthContext {
  /** Public URL of the instance, without a trailing slash. */
  baseUrl: string;
  owner: OwnerCode;
  check: OwnerCheck;
  mint: TokenMint;
  clients: ClientRegistry;
  session: SessionStore;
  verifySession: Verifier;
}

export interface AuthSettings {
  baseUrl: string;
  store: Store;
  verifySession: Verifier;
  /** OLAT_MCP_SESSION_KEY; generated and kept in ``store`` when absent. */
  sessionKey?: string | undefined;
  /** OLAT_MCP_OWNER_CODE; claimed with POST /claim when absent. */
  ownerCode?: string | undefined;
  /** Milliseconds to wait after a wrong owner code; tests set it to 0. */
  failureDelayMs?: number;
  clock?: () => number;
}

/** Wire the owner-code authorization server together. */
export async function createAuthContext(settings: AuthSettings): Promise<AuthContext> {
  const { store, clock = Date.now } = settings;
  const owner = new OwnerCode(store, settings.ownerCode || undefined);
  const keys = await deriveKeys(await masterSecret(settings.sessionKey, store));
  return {
    baseUrl: settings.baseUrl.replace(/\/+$/, ""),
    owner,
    check: new OwnerCheck(owner, store, settings.failureDelayMs ?? 1000, clock),
    mint: new TokenMint(new Sealer(keys.tokens, clock), store),
    clients: new ClientRegistry(store, keys.clients, clock),
    session: new SessionStore(store, keys.session),
    verifySession: settings.verifySession,
  };
}
