import { expect, test } from "vitest";
import { redirectMatches } from "../../src/auth/authorize.ts";
import { bodyOf, challengeOf, query, register, VERIFIER } from "../support/owner-flow.ts";
import { OwnerServer, REDIRECT } from "../support/owner-server.ts";

async function ask(server: OwnerServer, fields: Record<string, string>, method = "GET") {
  const base = {
    response_type: "code",
    code_challenge: await challengeOf(VERIFIER),
    code_challenge_method: "S256",
    state: "s",
  };
  const params = new URLSearchParams({ ...base, ...fields });
  if (method === "POST") {
    return server.form("/authorize", Object.fromEntries(params));
  }
  return server.fetch(`/authorize?${params}`);
}

test("loopback redirects may use any port", () => {
  expect(redirectMatches("http://127.0.0.1:5000/cb", "http://127.0.0.1/cb")).toBe(true);
  expect(redirectMatches("http://127.0.0.1:5000/cb", "http://127.0.0.1/other")).toBe(false);
  expect(redirectMatches("https://evil.example:5000/cb", "https://evil.example/cb")).toBe(false);
  expect(redirectMatches("nonsense", "http://127.0.0.1/cb")).toBe(false);
});

test("unknown clients and bad redirects get an error page, not a redirect", async () => {
  const server = await OwnerServer.create();
  expect((await bodyOf(ask(server, { client_id: "nobody" }))).error).toBe("invalid_client");
  const two = await register(server, { redirect_uris: [REDIRECT, "https://other.example/cb"] });
  const missing = await ask(server, { client_id: two.client_id });
  expect(missing.status).toBe(400);
  const wrong = await ask(server, {
    client_id: two.client_id,
    redirect_uri: "https://evil.example/",
  });
  expect((await bodyOf(wrong)).error).toBe("invalid_request");
});

test("a single registered redirect is used when none is given; POST works too", async () => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server);
  const response = await ask(server, { client_id }, "POST");
  expect(response.status).toBe(302);
  expect(query(response.headers.get("location")).request).toBeTruthy();
});

test.each([
  [{ response_type: "token" }, "unsupported_response_type"],
  [{ code_challenge_method: "plain" }, "invalid_request"],
  [{ code_challenge: "" }, "invalid_request"],
  [{ resource: "not a url" }, "invalid_request"],
  [{ scope: "admin" }, "invalid_scope"],
])("problems are redirected back to the client (%o)", async (fields, error) => {
  const server = await OwnerServer.create();
  const { client_id } = await register(server, { scope: "read" });
  const response = await ask(server, { client_id, redirect_uri: REDIRECT, ...fields });
  expect(response.status).toBe(302);
  const args = query(response.headers.get("location"));
  expect(args.error).toBe(error);
  expect(args.state).toBe("s");
});
