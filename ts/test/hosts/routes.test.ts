import { expect, test } from "vitest";
import { createApp, route } from "../../src/hosts/routes.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import {
  ACCEPT,
  ChatGpt,
  type Http,
  LEGACY_REDIRECT,
  STABLE_REDIRECT,
} from "../support/chatgpt.ts";

const BASE = "https://olat-mcp-abc.a.run.app";
const OWNER = "owner-code-that-is-long-enough";
const INIT = {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "openai-mcp", version: "1" },
};

async function hosted(): Promise<Http> {
  const app = await createApp({
    baseUrl: `${BASE}/`,
    store: new MemoryStore(),
    ownerCode: OWNER,
    touch: async (s) => s,
    failureDelayMs: 0,
  });
  return (url, init) => route(new Request(new URL(url, BASE), init), app);
}

async function rpc(response: Response): Promise<Record<string, unknown>> {
  expect(response.status).toBe(200);
  return ((await response.json()) as { result: Record<string, unknown> }).result;
}

/** Discovery, registration, consent and the code exchange; returns the tokens. */
async function connect(chatgpt: ChatGpt): Promise<Record<string, string>> {
  await chatgpt.discover();
  expect(chatgpt.meta.code_challenge_methods_supported).toContain("S256");
  await chatgpt.register();
  const code = await chatgpt.authorize(OWNER);
  const verifier = chatgpt.verifier;
  const redirect = chatgpt.redirect;
  return chatgpt.token({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirect,
    code_verifier: verifier,
  });
}

type Tools = { tools: { name: string; annotations: { readOnlyHint: boolean } }[] };

test.each([
  [STABLE_REDIRECT, "client_secret_post"],
  [LEGACY_REDIRECT, "none"],
])("ChatGPT connects and lists read-only tools (%s)", async (redirect, method) => {
  const chatgpt = new ChatGpt(await hosted(), redirect, method);
  const tokens = await connect(chatgpt);
  const access = tokens.access_token ?? "";
  expect((await rpc(await chatgpt.mcp(access, "initialize", INIT))).serverInfo).toBeTruthy();
  const { tools } = (await rpc(await chatgpt.mcp(access, "tools/list", {}))) as Tools;
  expect(tools.map((t) => t.name)).toContain("session_status");
  expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
  const refresh = tokens.refresh_token ?? "";
  const renewed = await chatgpt.token({ grant_type: "refresh_token", refresh_token: refresh });
  const again = await chatgpt.mcp(renewed.access_token ?? "", "tools/list", {});
  expect((await rpc(again)).tools).toBeTruthy();
});

test("a stale token sends ChatGPT back to sign-in", async () => {
  const chatgpt = new ChatGpt(await hosted());
  await chatgpt.discover();
  const response = await chatgpt.mcp("expired-or-forged", "tools/list", {});
  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toContain("resource_metadata=");
});

test("the MCP endpoint needs a token; unknown paths are 404", async () => {
  const http = await hosted();
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" });
  const response = await http("/mcp", { method: "POST", body, headers: ACCEPT });
  expect(response.status).toBe(401);
  const metadata = (await (await http("/.well-known/oauth-authorization-server")).json()) as {
    issuer: string;
  };
  expect(metadata.issuer).toBe(BASE);
  expect((await http("/nothing")).status).toBe(404);
});
