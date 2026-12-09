/** Dynamic client registration (RFC 7591), open to anyone but rate limited. */
import { randomToken } from "../crypto/base64.ts";
import type { ClientInfo } from "./clients.ts";
import { RegistrationError } from "./clients.ts";
import type { AuthContext } from "./context.ts";
import { json, oauthError } from "./http.ts";

const AUTH_METHODS = new Set(["none", "client_secret_post", "client_secret_basic"]);
const GRANTS = ["authorization_code", "refresh_token"];

/** POST /register: 201 with the client, or 400 ``invalid_client_metadata``. */
export async function register(request: Request, ctx: AuthContext): Promise<Response> {
  let client: ClientInfo;
  try {
    client = newClient(await request.json(), ctx.mint.sealer.seconds());
    await ctx.clients.register(client);
  } catch (error) {
    const known = error instanceof RegistrationError;
    return oauthError("invalid_client_metadata", known ? error.message : "invalid client metadata");
  }
  return json(client, 201);
}

function newClient(body: unknown, now: number): ClientInfo {
  const meta = asMetadata(body);
  const method = String(meta.token_endpoint_auth_method ?? "client_secret_post");
  checkSupported(meta, method);
  const client: ClientInfo = {
    ...meta,
    token_endpoint_auth_method: method,
    grant_types: GRANTS,
    response_types: ["code"],
    client_id: crypto.randomUUID(),
    client_id_issued_at: now,
  };
  if (method !== "none") {
    client.client_secret = randomToken(32);
  }
  return client;
}

function checkSupported(meta: Metadata, method: string): void {
  const grants = meta.grant_types ?? GRANTS;
  const responses = meta.response_types ?? ["code"];
  if (!AUTH_METHODS.has(method) || !sameSet(grants, GRANTS) || !sameSet(responses, ["code"])) {
    throw new RegistrationError("unsupported client metadata");
  }
}

type Metadata = Partial<ClientInfo> & { redirect_uris: string[] };

function asMetadata(body: unknown): Metadata {
  const meta = body as Record<string, unknown> | null;
  const uris = meta?.redirect_uris;
  const valid =
    Array.isArray(uris) &&
    uris.length > 0 &&
    uris.every((u) => typeof u === "string" && URL.canParse(u));
  const name = meta?.client_name;
  if (!valid || (name !== undefined && typeof name !== "string")) {
    throw new RegistrationError("redirect_uris must be a list of URLs");
  }
  const { client_id: _id, client_secret: _secret, ...rest } = meta as Metadata;
  return rest;
}

function sameSet(given: unknown, expected: string[]): boolean {
  return Array.isArray(given) && given.length > 0 && given.every((g) => expected.includes(g));
}
