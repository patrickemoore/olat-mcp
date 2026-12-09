import { expect, test } from "vitest";
import { refusal } from "../../../src/hosts/google/caller.ts";
import { KEEPALIVE, oidc, testKeys } from "../../support/google.ts";

const call = (authorization?: string) =>
  refusal(
    new Request("https://x.example/keepalive", {
      method: "POST",
      headers: authorization ? { Authorization: authorization } : {},
    }),
    { email: KEEPALIVE },
    testKeys,
  );

test("the uptime check's token is accepted, whatever its audience", async () => {
  expect(await call(`Bearer ${await oidc()}`)).toBeNull();
  expect(
    await call(`Bearer ${await oidc({ aud: "https://olat-mcp-7a37q2hq3a-oa.a.run.app" })}`),
  ).toBeNull();
  expect(await call(`Bearer ${await oidc({ iss: "accounts.google.com" })}`)).toBeNull();
});

test.each([
  [undefined, 401],
  ["Basic abc", 401],
  ["Bearer not-a-jwt", 403],
  ["Bearer a.b.c", 403],
])("other callers are refused (%s)", async (authorization, status) => {
  expect((await call(authorization))?.status).toBe(status);
});

test.each([
  { email: "someone@example.com" },
  { email: "budget@project.iam.gserviceaccount.com" },
  { email_verified: false },
  { iss: "https://evil.example" },
  { exp: 1 },
  { iat: undefined },
])("tokens with wrong claims are refused (%o)", async (overrides) => {
  expect((await call(`Bearer ${await oidc(overrides)}`))?.status).toBe(403);
});

test("tokens with another key, algorithm or a bad signature are refused", async () => {
  expect((await call(`Bearer ${await oidc({}, { kid: "other" })}`))?.status).toBe(403);
  expect((await call(`Bearer ${await oidc({}, { alg: "none" })}`))?.status).toBe(403);
  const token = await oidc();
  expect((await call(`Bearer ${token.slice(0, -4)}AAAA`))?.status).toBe(403);
  expect((await call(`Bearer ${token.split(".").slice(0, 2).join(".")}.!!`))?.status).toBe(403);
});

test("with an audience, only tokens naming it are accepted", async () => {
  const caller = { email: KEEPALIVE, audience: "https://olat-mcp-abc.a.run.app" };
  const check = async (aud: unknown) => {
    const token = await oidc({ aud });
    const request = new Request("https://x.example/budget", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    return (await refusal(request, caller, testKeys))?.status ?? null;
  };
  expect(await check("https://olat-mcp-abc.a.run.app")).toBeNull();
  expect(await check(["https://other.example", "https://olat-mcp-abc.a.run.app"])).toBeNull();
  expect(await check("https://elsewhere.example")).toBe(403);
  expect(await check(["https://elsewhere.example"])).toBe(403);
});
