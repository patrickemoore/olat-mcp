import { expect, test } from "vitest";
import { challenge, handleAuthRoute } from "../../src/auth/index.ts";
import { bodyOf } from "../support/owner-flow.ts";
import { BASE, OwnerServer } from "../support/owner-server.ts";

test("protected resource metadata points at this server", async () => {
  const server = await OwnerServer.create();
  for (const path of [
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/mcp",
  ]) {
    const body = await bodyOf(server.fetch(path));
    expect(body.resource).toBe(`${BASE}/mcp`);
    expect(body.authorization_servers).toEqual([BASE]);
  }
});

test("authorization server metadata advertises DCR and PKCE S256", async () => {
  const server = await OwnerServer.create();
  const response = await server.fetch("/.well-known/oauth-authorization-server");
  expect(response.headers.get("access-control-allow-origin")).toBe("*");
  const body = await bodyOf(response);
  expect(body.issuer).toBe(BASE);
  expect(body.registration_endpoint).toBe(`${BASE}/register`);
  expect(body.code_challenge_methods_supported).toEqual(["S256"]);
});

test("the challenge names the metadata URL", async () => {
  const server = await OwnerServer.create();
  const response = challenge(server.ctx);
  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toContain(
    `resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`,
  );
});

test("other paths are not auth routes; wrong methods get 405", async () => {
  const server = await OwnerServer.create();
  expect(await handleAuthRoute(new Request(`${BASE}/mcp`), server.ctx)).toBeNull();
  const wrong = await server.fetch("/token");
  expect(wrong.status).toBe(405);
  expect(wrong.headers.get("allow")).toBe("POST");
});
