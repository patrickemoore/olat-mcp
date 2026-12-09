import { expect, test } from "vitest";
import { sameSecret, sha256 } from "../../src/crypto/compare.ts";

test("secrets compare by value, whatever their length", async () => {
  expect(await sameSecret("abc", "abc")).toBe(true);
  expect(await sameSecret("abc", "abd")).toBe(false);
  expect(await sameSecret("abc", "")).toBe(false);
  expect(await sha256("")).toHaveLength(32);
});
