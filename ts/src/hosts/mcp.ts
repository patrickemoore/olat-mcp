/** /mcp: Streamable HTTP, stateless, answering with plain JSON instead of an SSE stream. */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer, type ServerDeps } from "../server/app.ts";

/**
 * Serve one MCP request with a fresh server and transport.
 *
 * Stateless means there is no session to delete and no stream to open with GET, so only
 * POST is served; the spec allows 405 for the rest.
 */
export async function handleMcp(request: Request, deps: ServerDeps): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const server = createMcpServer(deps);
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
