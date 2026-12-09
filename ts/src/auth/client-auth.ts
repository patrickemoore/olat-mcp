/** Authenticates the client at the token and revocation endpoints. */
import { sameSecret } from "../crypto/compare.ts";
import type { ClientInfo } from "./clients.ts";
import type { AuthContext } from "./context.ts";
import { oauthError } from "./http.ts";

interface Credentials {
  id: string;
  secret: string | null;
}

/** The client named by the request, or a 401 ``invalid_client`` response. */
export async function authenticate(
  request: Request,
  form: URLSearchParams,
  ctx: AuthContext,
): Promise<ClientInfo | Response> {
  const given = basic(request) ?? {
    id: form.get("client_id") ?? "",
    secret: form.get("client_secret"),
  };
  const client = await ctx.clients.get(given.id);
  if (client === null) {
    return oauthError("invalid_client", "Invalid client_id", 401);
  }
  if (
    client.client_secret &&
    !(given.secret && (await sameSecret(given.secret, client.client_secret)))
  ) {
    return oauthError("invalid_client", "Invalid client_secret", 401);
  }
  return client;
}

/** Credentials from an HTTP Basic header (client_secret_basic), if there is one. */
function basic(request: Request): Credentials | null {
  const [scheme = "", value = ""] = (request.headers.get("Authorization") ?? "").split(" ");
  if (scheme.toLowerCase() !== "basic") {
    return null;
  }
  try {
    const [id = "", ...secret] = atob(value).split(":");
    return { id: decodeURIComponent(id), secret: decodeURIComponent(secret.join(":")) };
  } catch {
    return null;
  }
}
