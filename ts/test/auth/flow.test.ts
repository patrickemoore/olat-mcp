import { expect, test } from "vitest";
import { verifyBearer } from "../../src/auth/index.ts";
import { bodyOf, exchange, getCode, refresh, register } from "../support/owner-flow.ts";
import { BASE, OwnerServer } from "../support/owner-server.ts";

const withToken = (token: string) =>
  new Request(`${BASE}/mcp`, { headers: { Authorization: `Bearer ${token}` } });

test("full flow with refresh rotation", async () => {
  const server = await OwnerServer.create();
  const client = await register(server, { client_name: "Claude" });
  const code = await getCode(server, client.client_id);
  const tokens = await bodyOf(exchange(server, client.client_id, code));
  expect(tokens.token_type).toBe("Bearer");
  expect(tokens.expires_in).toBe(3600);
  expect(await verifyBearer(withToken(tokens.access_token), server.ctx)).toBe(true);
  const rotated = await refresh(server, client.client_id, tokens.refresh_token);
  expect(rotated.status).toBe(200);
  const renewed = await bodyOf(rotated);
  expect(renewed.refresh_token).not.toBe(tokens.refresh_token);
  expect(await verifyBearer(withToken(renewed.access_token), server.ctx)).toBe(true);
  const again = await refresh(server, client.client_id, tokens.refresh_token);
  expect(again.status).toBe(401);
  expect((await bodyOf(again)).error).toBe("invalid_grant");
});

test("a code is single use", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server);
  const code = await getCode(server, client_id);
  expect((await exchange(server, client_id, code)).status).toBe(200);
  const reuse = await exchange(server, client_id, code);
  expect(reuse.status).toBe(401);
  expect((await bodyOf(reuse)).error).toBe("invalid_grant");
});

test("a code of another client is rejected", async () => {
  const server = await OwnerServer.create();
  const mine = (await register(server)).client_id;
  const theirs = (await register(server)).client_id;
  const code = await getCode(server, mine);
  expect((await bodyOf(exchange(server, theirs, code))).error).toBe("invalid_grant");
  expect((await exchange(server, mine, code)).status).toBe(200);
});

test("tokens of the wrong kind are rejected", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server);
  const code = await getCode(server, client_id);
  expect(await verifyBearer(withToken(code), server.ctx)).toBe(false);
  const tokens = await bodyOf(exchange(server, client_id, code));
  expect(await verifyBearer(withToken(tokens.refresh_token), server.ctx)).toBe(false);
  const asRefresh = await refresh(server, client_id, tokens.access_token);
  expect((await bodyOf(asRefresh)).error).toBe("invalid_grant");
});

test("refresh cannot widen the scope, but may narrow it", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server, { scope: "read write" });
  const code = await getCode(server, client_id);
  const tokens = await bodyOf(exchange(server, client_id, code));
  const wider = await refresh(server, client_id, tokens.refresh_token, { scope: "admin" });
  expect(wider.status).toBe(400);
  expect((await bodyOf(wider)).error).toBe("invalid_scope");
  const same = await refresh(server, client_id, tokens.refresh_token, { scope: "" });
  expect(same.status).toBe(200);
  expect((await bodyOf(same)).scope).toBeUndefined();
});

test("verifyBearer refuses requests without a token", async () => {
  const server = await OwnerServer.create();
  expect(await verifyBearer(new Request(`${BASE}/mcp`), server.ctx)).toBe(false);
});
