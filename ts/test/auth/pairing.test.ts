import { expect, test } from "vitest";
import { COOKIE, claudeLink } from "../../src/auth/pairing.ts";
import { authorize, bodyOf, register } from "../support/owner-flow.ts";
import { BASE, OWNER, OwnerServer } from "../support/owner-server.ts";

const AUTH = { Authorization: `Bearer ${OWNER}` };

/** Pair this test browser as the owner's; return where /remember sent it. */
async function remember(server: OwnerServer): Promise<string> {
  const pair = await server.fetch("/pair", { method: "POST", headers: AUTH });
  expect(pair.status).toBe(200);
  const { url } = await bodyOf(pair);
  expect(url.startsWith(`${BASE}/remember?ticket=`)).toBe(true);
  const answer = await server.fetch(url.slice(BASE.length));
  expect(answer.status).toBe(302);
  const cookie = answer.headers.get("set-cookie") ?? "";
  expect(cookie.startsWith(`${COOKIE}=`)).toBe(true);
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  expect(cookie.toLowerCase()).toContain("samesite=lax");
  return answer.headers.get("location") ?? "";
}

test("/pair needs the owner code", async () => {
  const server = await OwnerServer.create();
  expect((await server.fetch("/pair", { method: "POST" })).status).toBe(401);
  const bad = { Authorization: "Bearer nope" };
  expect((await server.fetch("/pair", { method: "POST", headers: bad })).status).toBe(401);
});

test("/remember goes on to Claude", async () => {
  const server = await OwnerServer.create();
  const location = await remember(server);
  expect(location).toBe(claudeLink(BASE));
  expect(new URL(location).searchParams.get("connectorUrl")).toBe(`${BASE}/mcp`);
});

test("a forged ticket sets no cookie", async () => {
  const server = await OwnerServer.create();
  const answer = await server.fetch("/remember?ticket=forged");
  expect(answer.status).toBe(400);
  expect(answer.headers.get("set-cookie")).toBeNull();
  expect((await server.fetch("/remember")).status).toBe(400);
});

test("a remembered browser connects without the code", async () => {
  const server = await OwnerServer.create();
  await remember(server);
  const request = await authorize(server, (await register(server)).client_id);
  const page = await server.fetch(`/consent?${new URLSearchParams({ request })}`);
  const text = await page.text();
  expect(text).toContain("remembered as yours");
  expect(text).not.toContain('name="owner_code"');
  const done = await server.form("/consent", { request });
  expect(done.status).toBe(302);
  expect(done.headers.get("location")).toContain("code=");
});

test("other browsers still need the code", async () => {
  const server = await OwnerServer.create();
  const request = await authorize(server, (await register(server)).client_id);
  server.jar.set(COOKIE, "forged");
  expect((await server.form("/consent", { request })).status).toBe(401);
});
