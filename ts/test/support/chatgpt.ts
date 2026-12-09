/**
 * The OAuth steps ChatGPT takes to connect a custom MCP server, as OpenAI documents them
 * (developers.openai.com/plugins/build/auth, December 2026). Each step takes its URL from
 * the previous answer, as ChatGPT does.
 */
import { expect } from "vitest";
import { challengeOf, query } from "./owner-flow.ts";

export const STABLE_REDIRECT = "https://chatgpt.com/connector_platform_oauth_redirect";
export const LEGACY_REDIRECT = "https://chatgpt.com/connector/oauth/cb_0123456789";
export const ACCEPT = { Accept: "application/json, text/event-stream" };
type Endpoint = "resource" | "registration_endpoint" | "authorization_endpoint" | "token_endpoint";
type Json = Record<string, unknown> & Record<Endpoint, string>;
type Resource = { resource: string; authorization_servers: string[] };
export type Http = (url: string, init?: RequestInit) => Promise<Response>;

export class ChatGpt {
  readonly verifier = "chatgpt-verifier-0123456789-abcdefghijklmnopqrstuvwxyz";
  meta = {} as Json;
  client: Record<string, string> = {};

  readonly http: Http;
  readonly redirect: string;
  readonly authMethod: string;

  constructor(http: Http, redirect = STABLE_REDIRECT, authMethod = "client_secret_post") {
    this.http = http;
    this.redirect = redirect;
    this.authMethod = authMethod;
  }

  /** 401 from /mcp, then protected resource and authorization server metadata. */
  async discover(): Promise<void> {
    const challenge = await this.http("/mcp", { method: "POST", body: "{}", headers: ACCEPT });
    const header = challenge.headers.get("www-authenticate") ?? "";
    const resource = await this.get<Resource>(/resource_metadata="([^"]+)"/.exec(header)?.[1]);
    const issuer = resource.authorization_servers[0] ?? "";
    const wellKnown = `${issuer.replace(/\/$/, "")}/.well-known/oauth-authorization-server`;
    this.meta = { ...(await this.get<Json>(wellKnown)), resource: resource.resource };
    expect(this.meta.issuer).toBe(issuer);
  }

  private async get<T>(url = ""): Promise<T> {
    return (await (await this.http(url)).json()) as T;
  }

  /** Dynamic client registration, once per connection. */
  async register(): Promise<void> {
    const body = {
      client_name: "ChatGPT",
      redirect_uris: [this.redirect],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: this.authMethod,
    };
    const init = { method: "POST", body: JSON.stringify(body) };
    const response = await this.http(this.meta.registration_endpoint, init);
    expect(response.status).toBe(201);
    this.client = (await response.json()) as Record<string, string>;
  }

  /** Authorization code with PKCE S256 and ``resource``; the user types the owner code. */
  async authorize(ownerCode: string): Promise<string> {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: this.client.client_id ?? "",
      redirect_uri: this.redirect,
      code_challenge: await challengeOf(this.verifier),
      code_challenge_method: "S256",
      state: "chatgpt-state",
      resource: this.meta.resource,
    });
    const page = await this.http(`${this.meta.authorization_endpoint}?${params}`);
    const pending = query(page.headers.get("location")).request ?? "";
    const body = new URLSearchParams({ request: pending, owner_code: ownerCode });
    const back = await this.http("/consent", { method: "POST", body });
    expect(back.headers.get("location")?.startsWith(`${this.redirect}?`)).toBe(true);
    const answer = query(back.headers.get("location"));
    expect(answer.state).toBe("chatgpt-state");
    return answer.code ?? "";
  }

  /** The token endpoint, with the client's credentials and ``resource``. */
  async token(grant: Record<string, string>): Promise<Record<string, string>> {
    const secret = this.client.client_secret ? { client_secret: this.client.client_secret } : {};
    const id = this.client.client_id ?? "";
    const form = { client_id: id, resource: this.meta.resource, ...secret, ...grant };
    const init = { method: "POST", body: new URLSearchParams(form) };
    const response = await this.http(this.meta.token_endpoint, init);
    expect(response.status).toBe(200);
    return (await response.json()) as Record<string, string>;
  }

  mcp(token: string, method: string, params: Record<string, unknown>): Promise<Response> {
    const auth = { Authorization: `Bearer ${token}` };
    const headers = { ...ACCEPT, "Content-Type": "application/json", ...auth };
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
    return this.http(this.meta.resource, { method: "POST", headers, body });
  }
}
