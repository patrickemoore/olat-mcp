import { expect, test } from "vitest";
import { OWNER_HASH_KEY, OwnerCode } from "../../src/auth/owner-code.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { bodyOf } from "../support/owner-flow.ts";
import { OwnerServer } from "../support/owner-server.ts";

test("the owner code must be long", () => {
  expect(() => new OwnerCode(new MemoryStore(), "short")).toThrow("at least 20");
});

test("a configured code can't be claimed", async () => {
  const owner = new OwnerCode(new MemoryStore(), "a-configured-code-long-enough");
  expect(await owner.claim()).toBeNull();
  expect(await owner.matches("a-configured-code-long-enough")).toBe(true);
});

test("a fresh instance is claimed once, and only its hash is kept", async () => {
  const store = new MemoryStore();
  const owner = new OwnerCode(store);
  expect(await owner.matches("")).toBe(false);
  const code = (await owner.claim()) ?? "";
  expect(code.length).toBeGreaterThanOrEqual(20);
  expect(await store.get(OWNER_HASH_KEY)).not.toContain(code);
  expect(await owner.claim()).toBeNull();
  expect(await owner.matches(code)).toBe(true);
  expect(await owner.matches(`${code}x`)).toBe(false);
});

test("POST /claim hands out the code to the first caller only", async () => {
  const server = await OwnerServer.create({ ownerCode: undefined });
  const first = await server.fetch("/claim", { method: "POST" });
  expect(first.status).toBe(201);
  const body = await bodyOf(first);
  expect(body.mcp_url).toBe("https://olat.example.run.app/mcp");
  const auth = { Authorization: `Bearer ${body.owner_code}` };
  expect((await server.fetch("/pair", { method: "POST", headers: auth })).status).toBe(200);
  expect((await server.fetch("/claim", { method: "POST" })).status).toBe(409);
});
