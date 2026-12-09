/**
 * The MCP server with its tools. This placeholder has only ``session_status``; the full
 * set of OLAT tools replaces it, keeping ``createMcpServer`` and ``ServerDeps``.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SeenStore } from "../storage/seen.ts";
import type { SessionStore } from "../storage/session.ts";
import { VERSION } from "../version.ts";

/** What the tools need from the host. */
export interface ServerDeps {
  /** The stored OLAT session (load, save with refreshed cookies, clear). */
  session: SessionStore;
  /** First-seen dates for the changes tool. */
  seen: SeenStore;
  /** Public URL of the instance, without a trailing slash. */
  baseUrl: string;
  now(): Date;
}

export const SIGNED_IN = "An OLAT session is stored. The server keeps it alive by itself.";
export const NO_SESSION =
  "No OLAT session is stored. Run `olat-mcp login` on your computer and sign in with edu-ID.";

/** A fresh MCP server for one request. */
export function createMcpServer(deps: ServerDeps): McpServer {
  const server = new McpServer({ name: "olat-mcp", version: VERSION });
  server.registerTool(
    "session_status",
    {
      description: "Check whether an OLAT session is stored and when the user signed in.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      const state = await deps.session.load();
      const status = { signed_in: state !== null, signed_in_at: state?.signed_in_at ?? null };
      const message = state === null ? NO_SESSION : SIGNED_IN;
      return { content: [{ type: "text", text: JSON.stringify({ ...status, message }) }] };
    },
  );
  return server;
}
