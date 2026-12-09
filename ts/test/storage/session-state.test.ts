import { expect, test } from "vitest";
import { newWindowId, parseSession } from "../../src/storage/session-state.ts";

test("missing fields get the Python defaults", () => {
  const state = parseSession(JSON.stringify({ cookies: [{ name: "a", value: "b" }] }));
  expect(state?.cookies).toEqual([{ name: "a", value: "b", domain: "lms.uzh.ch", path: "/" }]);
  expect(state?.window_id).toMatch(/^\d{10}$/);
  expect(state?.signed_in_at).toBeNull();
});

test("a full session is kept as is", () => {
  const full = { cookies: [], window_id: "7", signed_in_at: "2026-12-01T10:00:00+00:00" };
  expect(parseSession(JSON.stringify(full))).toEqual(full);
});

test.each([
  "",
  "null",
  '{"cookies": {}}',
  '{"cookies": [3]}',
  '{"cookies": [{"name": "a", "value": "b", "x": 1}]}',
])("rejects %s", (text) => {
  expect(parseSession(text)).toBeNull();
});

test("window ids have ten digits", () => {
  expect(newWindowId()).toMatch(/^[12]\d{9}$/);
});
