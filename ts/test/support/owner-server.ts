/** The auth routes wired to an in-memory store, plus a cookie-keeping client for them. */
import {
  type AuthContext,
  createAuthContext,
  handleAuthRoute,
  type Verifier,
} from "../../src/auth/index.ts";
import { MemoryStore } from "../../src/storage/memory.ts";

export const OWNER = "correct-horse-battery-staple";
export const BASE = "https://olat.example.run.app";
export const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
export const KEY = "a-session-key-that-is-long-enough-0123456789";

/** A session check that OLAT always passes. */
export const accept: Verifier = async (state) => state;

export interface ServerOptions {
  verify?: Verifier;
  ownerCode?: string | undefined;
  failureDelayMs?: number;
}

export class OwnerServer {
  now = Date.now();
  readonly store = new MemoryStore(() => this.now);
  readonly jar = new Map<string, string>();
  ctx!: AuthContext;

  static async create(options: ServerOptions = {}): Promise<OwnerServer> {
    const server = new OwnerServer();
    server.ctx = await createAuthContext({
      baseUrl: `${BASE}/`,
      store: server.store,
      sessionKey: KEY,
      ownerCode: "ownerCode" in options ? options.ownerCode : OWNER,
      verifySession: options.verify ?? accept,
      failureDelayMs: options.failureDelayMs ?? 0,
      clock: () => server.now,
    });
    return server;
  }

  /** Send a request to the auth routes, keeping cookies like a browser. */
  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.jar.size > 0) {
      headers.set("Cookie", [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "));
    }
    const response = await handleAuthRoute(
      new Request(`${BASE}${path}`, { ...init, headers }),
      this.ctx,
    );
    if (response === null) {
      throw new Error(`not an auth route: ${path}`);
    }
    for (const line of response.headers.getSetCookie()) {
      const [pair = ""] = line.split(";");
      const [name = "", ...value] = pair.split("=");
      this.jar.set(name, value.join("="));
    }
    return response;
  }

  /** POST a form. */
  form(path: string, fields: Record<string, string>, headers: HeadersInit = {}): Promise<Response> {
    const body = new URLSearchParams(fields).toString();
    const all = { "Content-Type": "application/x-www-form-urlencoded", ...headers };
    return this.fetch(path, { method: "POST", body, headers: all });
  }
}
