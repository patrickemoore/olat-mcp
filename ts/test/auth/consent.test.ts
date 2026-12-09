import { expect, test } from "vitest";
import { Sealer } from "../../src/auth/seal.ts";
import { utf8 } from "../../src/crypto/base64.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";
import { authorize, consent, register } from "../support/owner-flow.ts";
import { KEY, OWNER, OwnerServer, REDIRECT } from "../support/owner-server.ts";

const consentPage = (server: OwnerServer, request: string) =>
  server.fetch(`/consent?${new URLSearchParams({ request })}`);

test("the page names the client and the redirect host safely", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server, { client_name: '<script>x</script>"' });
  const page = await consentPage(server, await authorize(server, client_id));
  expect(page.status).toBe(200);
  const text = await page.text();
  expect(text).toContain("Connect to your olat-mcp");
  expect(text).toContain("&lt;script&gt;x&lt;/script&gt;&quot;");
  expect(text).not.toContain("<script>");
  expect(text).toContain('<span class="host">claude.ai</span>');
  expect(text).toContain('type="password" name="owner_code"');
  const csp = page.headers.get("content-security-policy") ?? "";
  expect(csp.startsWith("default-src 'none'; style-src 'unsafe-inline';")).toBe(true);
  expect(csp.endsWith("form-action 'self' https://claude.ai")).toBe(true);
  expect(page.headers.get("x-frame-options")).toBe("DENY");
  expect(page.headers.get("referrer-policy")).toBe("no-referrer");
  expect(page.headers.get("cache-control")).toBe("no-store");
});

test("an unnamed client with an app-scheme redirect", async () => {
  const server = await OwnerServer.create();
  const app = "com.example.app:/callback";
  const { client_id } = await register(server, { redirect_uris: [app] });
  const page = await consentPage(server, await authorize(server, client_id, app));
  const text = await page.text();
  expect(text).toContain(`<strong>${client_id}</strong>`);
  expect(text).toContain(`<span class="host">${app}</span>`);
  expect(page.headers.get("content-security-policy")?.endsWith("'self' com.example.app:")).toBe(
    true,
  );
});

test("a wrong code re-renders the page with an error", async () => {
  const server = await OwnerServer.create();
  const request = await authorize(server, (await register(server)).client_id);
  const wrong = await consent(server, request, "not-the-owner-code");
  expect(wrong.status).toBe(401);
  const text = await wrong.text();
  expect(text).toContain("That owner code is not right.");
  expect(text).toContain(`value="${request}"`);
  expect((await consent(server, request)).status).toBe(302);
});

test("lockout after ten failures, shared with /session", async () => {
  const server = await OwnerServer.create();
  const request = await authorize(server, (await register(server)).client_id);
  for (let i = 0; i < 10; i++) {
    expect((await consent(server, request, "guess")).status).toBe(401);
  }
  const locked = await consent(server, request);
  expect(locked.status).toBe(429);
  expect(await locked.text()).toContain("Too many wrong owner codes");
  const headers = { Authorization: `Bearer ${OWNER}` };
  expect((await server.fetch("/session", { method: "DELETE", headers })).status).toBe(429);
});

test("expired, forged or orphaned requests are refused", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server);
  const keys = await deriveKeys(utf8(KEY));
  const old = new Sealer(keys.tokens, () => Date.now() - 601_000);
  const claims = { client_id, redirect_uri: REDIRECT, state: null };
  const orphan = await new Sealer(keys.tokens).seal("request", { ...claims, client_id: "gone" });
  for (const request of [await old.seal("request", claims), "forged", "é", orphan, ""]) {
    const page = await consentPage(server, request);
    expect(page.status).toBe(400);
    expect(await page.text()).toContain("expired or is not valid");
    expect((await consent(server, request)).status).toBe(400);
  }
});

test("the code goes back without a state when the client sent none", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server);
  const keys = await deriveKeys(utf8(KEY));
  const claims = { client_id, redirect_uri: REDIRECT, state: null };
  const request = await new Sealer(keys.tokens).seal("request", claims);
  const back = await consent(server, request);
  expect(back.headers.get("location")).toMatch(
    /^https:\/\/claude\.ai\/api\/mcp\/auth_callback\?code=[^&]+$/,
  );
});
