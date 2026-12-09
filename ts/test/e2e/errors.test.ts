import { expect, test } from "vitest";
import { call, siteClient } from "../support/mcp.ts";

test.each([
  ["9999", "course 9999 not found or not accessible"],
  ["Quantum Basket Weaving", "0 courses match 'Quantum Basket Weaving'"],
  ["example", "3 courses match 'example'"],
])("an unknown course is a helpful tool error (%s)", async (course, message) => {
  const { mcp } = await siteClient();
  await expect(call(mcp, "course_tree", { course })).rejects.toThrow(message);
});
