/** ``olat-mcp serve``: the MCP server over stdio on this computer, or over HTTP on Cloud Run. */
import type { Server } from "node:http";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { createMcpServer } from "../../../server/app.ts";
import { createNodeServer, NODE_PDF_PAGES, type NodeOverrides } from "../server.ts";
import { settingsFromEnv } from "../settings.ts";
import type { CliDeps, Env } from "./deps.ts";
import { localStores } from "./local.ts";

/**
 * Serve HTTP on $PORT with the settings in ``env``, as Cloud Run runs the container.
 *
 * SIGTERM closes the server: Cloud Run sends it before stopping an instance, and Node as
 * the container's first process would otherwise ignore it.
 */
export async function serveHttp(env: Env, overrides: NodeOverrides = {}): Promise<Server> {
  const settings = settingsFromEnv(env);
  const server = await createNodeServer(settings, overrides);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(settings.port, "0.0.0.0", resolve);
  });
  process.once("SIGTERM", () => server.close());
  return server;
}

/** Serve MCP over stdio with this computer's stored session, for Claude Desktop. */
export async function serveStdio(
  deps: CliDeps,
  transport: Transport = new StdioServerTransport(),
): Promise<void> {
  const { session, seen } = await localStores(deps);
  // A local server has no public URL; nothing links back to it.
  const server = createMcpServer({
    session,
    seen,
    baseUrl: "",
    now: () => new Date(),
    olat: { fetch: deps.fetch },
    pdfPages: NODE_PDF_PAGES,
  });
  await server.connect(transport);
}
