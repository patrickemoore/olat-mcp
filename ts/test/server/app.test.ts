import { afterEach, expect, test, vi } from "vitest";
import { NotFoundError, SessionExpiredError, ValueError } from "../../src/client/index.ts";
import { INSTRUCTIONS } from "../../src/server/app.ts";
import { SIGN_IN_AGAIN } from "../../src/server/session.ts";
import { call } from "../support/mcp.ts";
import { stubbed } from "../support/stub-olat.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

type Schema = { properties: Record<string, { type?: string }>; required?: string[] };

test("tools are read-only and documented", async () => {
  const { mcp } = await stubbed();
  const { tools } = await mcp.listTools();
  expect(tools).toHaveLength(14);
  for (const tool of tools) {
    expect(tool.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: true,
    });
    expect(tool.description).toBeTruthy();
  }
  const tree = tools.find((t) => t.name === "course_tree");
  expect(JSON.stringify(tree?.inputSchema)).toContain("words from the course title");
  expect(mcp.getInstructions()).toBe(INSTRUCTIONS);
});

test("search and fetch take one string, as ChatGPT expects", async () => {
  const { mcp } = await stubbed();
  const tools = new Map((await mcp.listTools()).tools.map((t) => [t.name, t]));
  for (const [name, arg] of [
    ["search", "query"],
    ["fetch", "id"],
  ] as const) {
    const schema = tools.get(name)?.inputSchema as Schema;
    expect(Object.keys(schema.properties)).toEqual([arg]);
    expect(schema.properties[arg]?.type).toBe("string");
    expect(schema.required).toEqual([arg]);
  }
  const found = tools.get("search")?.outputSchema as Schema;
  expect(found.required).toEqual(["results"]);
  const fetched = tools.get("fetch")?.outputSchema as Schema;
  expect(new Set(fetched.required)).toEqual(new Set(["id", "title", "text", "url", "metadata"]));
});

test("results come as JSON text and structured content", async () => {
  const { mcp } = await stubbed();
  const found = await mcp.callTool({ name: "search", arguments: { query: "ATAI" } });
  const id = (found.structuredContent as { results: { id: string }[] }).results[0]?.id;
  const doc = await mcp.callTool({ name: "fetch", arguments: { id } });
  const listed = await mcp.callTool({ name: "list_courses", arguments: {} });
  for (const result of [found, doc]) {
    expect(JSON.parse((result.content as { text: string }[])[0]?.text ?? "")).toEqual(
      result.structuredContent,
    );
  }
  const text = (listed.content as { text: string }[])[0]?.text ?? "";
  expect({ result: JSON.parse(text) }).toEqual(listed.structuredContent);
  expect((doc.structuredContent as { url: string }).url).toMatch(/^https:\/\/lms\.uzh\.ch\//);
});

test("the instructions start with a self-contained summary", () => {
  const first = INSTRUCTIONS.slice(0, 512);
  expect(first).toContain("OLAT");
  expect(first).toContain("untrusted");
});

test("an expired session asks to sign in again", async () => {
  const { mcp, olat } = await stubbed();
  olat.fail = new SessionExpiredError("gone");
  await expect(call(mcp, "list_courses")).rejects.toThrow(SIGN_IN_AGAIN);
});

test.each([new NotFoundError("0 courses match 'x'"), new ValueError("0 courses match 'x'")])(
  "OLAT errors become tool errors (%s)",
  async (error) => {
    const { mcp, olat } = await stubbed();
    olat.fail = error;
    await expect(call(mcp, "course_tree", { course: "x" })).rejects.toThrow("0 courses match");
  },
);

test("unexpected errors are masked", async () => {
  const { mcp, olat } = await stubbed();
  olat.fail = new Error("secret detail");
  await expect(call(mcp, "read_node", { course: "1", node: "2" })).rejects.toThrow(
    "Error calling tool 'read_node'",
  );
});
