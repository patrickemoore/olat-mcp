import { describe, expect, test } from "vitest";
import type { SessionState } from "../../src/storage/session-state.ts";
import { OWNER, OwnerServer } from "../support/owner-server.ts";

const STATE: SessionState = {
  cookies: [{ name: "JSESSIONID", value: "secret-cookie", domain: "lms.uzh.ch", path: "/" }],
  window_id: "42",
  signed_in_at: null,
};
const AUTH = { Authorization: `Bearer ${OWNER}` };
const push = (server: OwnerServer, body: BodyInit, headers: HeadersInit = AUTH) =>
  server.fetch("/session", { method: "POST", body, headers });

test("push and clear", async () => {
  const server = await OwnerServer.create();
  expect((await push(server, JSON.stringify(STATE))).status).toBe(204);
  expect(await server.ctx.session.load()).toEqual(STATE);
  const cleared = await server.fetch("/session", { method: "DELETE", headers: AUTH });
  expect(cleared.status).toBe(204);
  expect(await server.ctx.session.load()).toBeNull();
});

describe.each([{}, { Authorization: "Bearer nope" }, { Authorization: OWNER }])(
  "a bad owner code (%o)",
  (headers) => {
    test("is 401", async () => {
      const server = await OwnerServer.create();
      const pushed = await push(server, JSON.stringify(STATE), headers);
      expect(pushed.status).toBe(401);
      expect(pushed.headers.get("www-authenticate")).toBe("Bearer");
      expect((await server.fetch("/session", { method: "DELETE", headers })).status).toBe(401);
      expect(await server.ctx.session.load()).toBeNull();
    });
  },
);

test.each([
  "not json",
  new Uint8Array([0xff]),
  "[]",
  "3",
  "{}",
  JSON.stringify({ cookies: [{ name: "a" }] }),
  JSON.stringify({ cookies: [{ name: 1, value: "v" }] }),
  JSON.stringify({ cookies: [], window_id: 7 }),
  JSON.stringify({ cookies: [], extra: 1 }),
  JSON.stringify({ cookies: [], signed_in_at: 5 }),
  JSON.stringify(STATE) + " ".repeat(70_000),
])("a bad body is 400 (%#)", async (body) => {
  const server = await OwnerServer.create();
  expect((await push(server, body)).status).toBe(400);
  expect(await server.ctx.session.load()).toBeNull();
});

test("session failures count towards the lockout", async () => {
  const server = await OwnerServer.create();
  for (let i = 0; i < 10; i++) {
    await push(server, "", { Authorization: "Bearer guess" });
  }
  expect((await push(server, JSON.stringify(STATE))).status).toBe(429);
});

test("a signed-out session is 422 and not saved", async () => {
  const server = await OwnerServer.create({
    verify: async () => {
      throw new Error("signed out");
    },
  });
  const pushed = await push(server, JSON.stringify(STATE));
  expect(pushed.status).toBe(422);
  expect(await pushed.text()).toContain("Sign in to lms.uzh.ch");
  expect(await server.ctx.session.load()).toBeNull();
});

test("a verified session is saved with refreshed cookies", async () => {
  const fresh = { ...STATE, cookies: [{ ...STATE.cookies[0], value: "fresh" }] } as SessionState;
  const server = await OwnerServer.create({ verify: async () => fresh });
  await push(server, JSON.stringify({ cookies: [{ name: "JSESSIONID", value: "x" }] }));
  expect(await server.ctx.session.load()).toEqual(fresh);
});

test.each(["/session", "/pair", "/claim"])("browsers may call %s", async (path) => {
  const server = await OwnerServer.create();
  const headers = { Origin: "chrome-extension://abc" };
  const preflight = await server.fetch(path, { method: "OPTIONS", headers });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
  expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");
  const denied = await server.fetch(path, { method: "POST" });
  expect([401, 409]).toContain(denied.status);
  expect(denied.headers.get("access-control-allow-origin")).toBe("*");
});
