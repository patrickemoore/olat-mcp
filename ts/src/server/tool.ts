/** Registering a tool: read-only annotations, JSON results and masked unexpected errors. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { ToolError } from "./errors.ts";

/** Every tool only reads; ChatGPT asks before each call of a tool without readOnlyHint. */
export const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: true };

/** Adds one tool to a server. */
export type Registrar = (server: McpServer) => void;

/** A tool: its name, texts, argument and result schemas, and what it does. */
export interface ToolSpec<Shape extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  input: Shape;
  /** The result; a list is wrapped as ``{"result": [...]}`` in the structured content. */
  output: z.ZodArray | z.ZodObject;
  run(args: z.infer<z.ZodObject<Shape>>): Promise<unknown>;
}

/** A {@link Registrar} for ``spec``. */
export function defineTool<Shape extends z.ZodRawShape>(spec: ToolSpec<Shape>): Registrar {
  const wrap = spec.output instanceof z.ZodArray;
  const config = {
    title: spec.title,
    description: spec.description,
    inputSchema: z.object(spec.input),
    outputSchema: wrap ? z.object({ result: spec.output }) : spec.output,
    annotations: READ_ONLY,
  };
  return (server) => {
    server.registerTool(spec.name, config, (args: unknown) =>
      result(spec.name, () => spec.run(args as z.infer<z.ZodObject<Shape>>)),
    );
  };
}

/** The tool result for what ``run`` returns, or for the error it raises. */
export async function result(name: string, run: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    const value = await run();
    const structured = (Array.isArray(value) ? { result: value } : value) as Record<
      string,
      unknown
    >;
    return {
      content: [{ type: "text", text: JSON.stringify(value) }],
      structuredContent: structured,
    };
  } catch (error) {
    const text = error instanceof ToolError ? error.message : `Error calling tool '${name}'`;
    return { content: [{ type: "text", text }], isError: true };
  }
}
