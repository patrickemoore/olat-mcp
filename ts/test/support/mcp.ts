/** An MCP client talking to the real server over Streamable HTTP, through the /mcp handler. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { cookie, newSession, type SessionState } from "../../src/client/index.ts";
import { handleMcp } from "../../src/hosts/mcp.ts";
import type { ServerDeps } from "../../src/server/app.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { SeenStore } from "../../src/storage/seen.ts";
import { memorySource } from "../client/helpers.ts";
import { SESSION_COOKIE } from "./site/data.ts";
import { FakeSite } from "./site/index.ts";

/** A connected client for ``deps``. */
export async function connect(deps: ServerDeps): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL("https://olat-mcp.test/mcp"), {
    fetch: (url, init) => handleMcp(new Request(url, init), deps),
  });
  const client = new Client({ name: "test", version: "1" });
  await client.connect(transport);
  return client;
}

/** Call ``tool``; its structured result (unwrapped from ``result``), or throw its error text. */
export async function call(client: Client, tool: string, args: Record<string, unknown> = {}) {
  const result = (await client.callTool({ name: tool, arguments: args })) as CallToolResult;
  if (result.isError) {
    throw new Error(result.content.map((c) => (c.type === "text" ? c.text : "")).join(""));
  }
  const structured = result.structuredContent ?? {};
  // biome-ignore lint/suspicious/noExplicitAny: test results are JSON of any shape
  return (Object.keys(structured).join() === "result" ? structured.result : structured) as any;
}

/** A signed-in session for the fake account. */
export const siteSession = (): SessionState =>
  newSession([cookie("JSESSIONID", SESSION_COOKIE)], "77");

/** The fake site, the session store and the server's dependencies, wired together. */
export function siteDeps(extra: Partial<ServerDeps> = {}) {
  const site = new FakeSite();
  const store = memorySource(siteSession());
  const deps: ServerDeps = {
    session: store,
    seen: new SeenStore(new MemoryStore()),
    baseUrl: "https://olat-mcp.test",
    now: () => new Date(),
    olat: { fetch: site.fetch, minIntervalMs: 0 },
    ...extra,
  };
  return { site, store, deps };
}

/** A client for the real server in front of the fake site. */
export async function siteClient(extra: Partial<ServerDeps> = {}) {
  const wired = siteDeps(extra);
  return { ...wired, mcp: await connect(wired.deps) };
}
