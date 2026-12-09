/**
 * Discovery: protected resource metadata (RFC 9728), authorization server metadata
 * (RFC 8414) and the 401 challenge on /mcp that points clients to them.
 */
import type { AuthContext } from "./context.ts";
import { json } from "./http.ts";

export const MCP_PATH = "/mcp";
export const PRM_PATH = "/.well-known/oauth-protected-resource";
export const AS_PATH = "/.well-known/oauth-authorization-server";

const PUBLIC = { "Access-Control-Allow-Origin": "*" };

/** The URL of the MCP endpoint, which is the protected resource. */
export function resourceUrl(ctx: AuthContext): string {
  return `${ctx.baseUrl}${MCP_PATH}`;
}

/** Protected resource metadata for /mcp. */
export function protectedResource(ctx: AuthContext): Response {
  const body = {
    resource: resourceUrl(ctx),
    authorization_servers: [ctx.baseUrl],
    bearer_methods_supported: ["header"],
    resource_name: "olat-mcp",
  };
  return json(body, 200, PUBLIC);
}

/** Authorization server metadata; the issuer is the base URL, compared as is by clients. */
export function authorizationServer(ctx: AuthContext): Response {
  const base = ctx.baseUrl;
  const body = {
    issuer: base,
    authorization_endpoint: `${base}/authorize`,
    token_endpoint: `${base}/token`,
    registration_endpoint: `${base}/register`,
    revocation_endpoint: `${base}/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic", "none"],
    revocation_endpoint_auth_methods_supported: [
      "client_secret_post",
      "client_secret_basic",
      "none",
    ],
  };
  return json(body, 200, PUBLIC);
}

/** 401 for /mcp without a valid token, naming the protected resource metadata. */
export function challenge(ctx: AuthContext): Response {
  const metadata = `${ctx.baseUrl}${PRM_PATH}${MCP_PATH}`;
  const header =
    'Bearer error="invalid_token", error_description="Authentication required", ' +
    `resource_metadata="${metadata}"`;
  const body = { error: "invalid_token", error_description: "Authentication required" };
  return json(body, 401, { "WWW-Authenticate": header });
}

/** The metadata routes, by path. */
export const METADATA_ROUTES: Record<string, (ctx: AuthContext) => Response> = {
  [PRM_PATH]: protectedResource,
  [`${PRM_PATH}${MCP_PATH}`]: protectedResource,
  [AS_PATH]: authorizationServer,
  [`${AS_PATH}${MCP_PATH}`]: authorizationServer,
};
