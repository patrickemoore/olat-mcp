import { expect, test } from "vitest";
import * as flow from "../support/owner-flow.ts";
import { BASE, OwnerServer, REDIRECT } from "../support/owner-server.ts";

async function confidential(server: OwnerServer) {
  const client = await flow.register(server, { token_endpoint_auth_method: "client_secret_basic" });
  return { ...client, code: await flow.getCode(server, client.client_id) };
}

const basic = (id: string, secret: string) => ({
  Authorization: `Basic ${btoa(`${id}:${secret}`)}`,
});
const grant = (code: string) => ({
  grant_type: "authorization_code",
  code,
  redirect_uri: REDIRECT,
  code_verifier: flow.VERIFIER,
});

test("clients with a secret authenticate with HTTP Basic or the form", async () => {
  const server = await OwnerServer.create();
  const c = await confidential(server);
  const wrong = await server.form("/token", grant(c.code), basic(c.client_id, "nope"));
  expect(wrong.status).toBe(401);
  expect((await flow.bodyOf(wrong)).error).toBe("invalid_client");
  const none = await server.form("/token", { ...grant(c.code), client_id: c.client_id });
  expect(none.status).toBe(401);
  const ok = await server.form("/token", grant(c.code), basic(c.client_id, c.client_secret ?? ""));
  expect(ok.status).toBe(200);
  const d = await confidential(server);
  const form = { ...grant(d.code), client_id: d.client_id, client_secret: d.client_secret ?? "" };
  expect((await server.form("/token", form)).status).toBe(200);
});

test("unknown clients, broken Basic headers and other grants are refused", async () => {
  const server = await OwnerServer.create();
  expect((await server.form("/token", { client_id: "nobody" })).status).toBe(401);
  const broken = await server.form("/token", {}, { Authorization: "Basic %%%" });
  expect(broken.status).toBe(401);
  const { client_id } = await flow.register(server);
  const other = await server.form("/token", { client_id, grant_type: "password" });
  expect((await flow.bodyOf(other)).error).toBe("unsupported_grant_type");
});

test("the code is bound to the redirect, the verifier and the resource", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await flow.register(server);
  const code = await flow.getCode(server, client_id);
  const base = { ...grant(code), client_id };
  const redirect = await server.form("/token", { ...base, redirect_uri: "https://other.example/" });
  expect((await flow.bodyOf(redirect)).error).toBe("invalid_request");
  const verifier = await server.form("/token", { ...base, code_verifier: "x".repeat(43) });
  expect((await flow.bodyOf(verifier)).error).toBe("invalid_grant");
  const short = await server.form("/token", { ...base, code_verifier: "short" });
  expect((await flow.bodyOf(short)).error).toBe("invalid_grant");
  expect((await server.form("/token", base)).status).toBe(200);
  expect((await server.form("/token", { ...base, code: "forged" })).status).toBe(401);
});

test("a resource given at authorize must match at the token endpoint", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await flow.register(server);
  const params = new URLSearchParams({
    client_id,
    redirect_uri: REDIRECT,
    response_type: "code",
    code_challenge: await flow.challengeOf(flow.VERIFIER),
    code_challenge_method: "S256",
    resource: `${BASE}/mcp`,
  });
  const page = await server.fetch(`/authorize?${params}`);
  const pending = flow.query(page.headers.get("location")).request ?? "";
  const code = flow.query((await flow.consent(server, pending)).headers.get("location")).code ?? "";
  const base = { ...grant(code), client_id };
  const other = await server.form("/token", { ...base, resource: "https://x.example/" });
  expect((await flow.bodyOf(other)).error).toBe("invalid_grant");
  const same = await server.form("/token", { ...base, resource: `${BASE}/mcp` });
  expect(same.status).toBe(200);
});

test("revoked tokens stop working; revoking twice is fine", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await flow.register(server);
  const tokens = await flow.bodyOf(
    flow.exchange(server, client_id, await flow.getCode(server, client_id)),
  );
  for (const token of [tokens.access_token, tokens.refresh_token, "forged"]) {
    expect((await server.form("/revoke", { client_id, token })).status).toBe(200);
  }
  expect(await server.ctx.mint.open("access", tokens.access_token)).toBeNull();
  expect(await server.ctx.mint.open("refresh", tokens.refresh_token)).toBeNull();
  expect(await server.ctx.mint.consume("access", tokens.access_token)).toBe(false);
  expect((await server.form("/revoke", { client_id: "nobody", token: "x" })).status).toBe(401);
});
