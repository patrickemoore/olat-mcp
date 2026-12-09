import { expect, test } from "vitest";
import { MAX_REGISTRATIONS } from "../../src/auth/clients.ts";
import { bodyOf, register } from "../support/owner-flow.ts";
import { OwnerServer, REDIRECT } from "../support/owner-server.ts";

const post = (server: OwnerServer, body: unknown) =>
  server.fetch("/register", { method: "POST", body: JSON.stringify(body) });

test("confidential clients get a secret, public ones none", async () => {
  const server = await OwnerServer.create();
  const secret = await register(server, { token_endpoint_auth_method: "client_secret_post" });
  expect(secret.client_secret).toBeTruthy();
  const byDefault = await register(server, { token_endpoint_auth_method: undefined });
  expect(byDefault.token_endpoint_auth_method).toBe("client_secret_post");
  const open = await register(server, { client_id: "mine", client_secret: "chosen" });
  expect(open.client_secret).toBeUndefined();
  expect(open.client_id).not.toBe("mine");
  expect(open.grant_types).toEqual(["authorization_code", "refresh_token"]);
});

test.each([
  {},
  { redirect_uris: [] },
  { redirect_uris: ["not a url"] },
  { redirect_uris: [REDIRECT], client_name: 3 },
  { redirect_uris: [REDIRECT], token_endpoint_auth_method: "private_key_jwt" },
  { redirect_uris: [REDIRECT], grant_types: ["client_credentials"] },
  { redirect_uris: [REDIRECT], response_types: ["token"] },
  null,
])("bad metadata is refused (%#)", async (body) => {
  const server = await OwnerServer.create();
  const response = await post(server, body);
  expect(response.status).toBe(400);
  expect((await bodyOf(response)).error).toBe("invalid_client_metadata");
});

test("a body that is not JSON is refused", async () => {
  const server = await OwnerServer.create();
  const response = await server.fetch("/register", { method: "POST", body: "{" });
  expect((await bodyOf(response)).error_description).toBe("invalid client metadata");
});

test("too many registrations are refused with a standard error", async () => {
  const server = await OwnerServer.create();
  for (let n = 0; n < MAX_REGISTRATIONS; n++) {
    await register(server);
  }
  const response = await post(server, { redirect_uris: [REDIRECT] });
  expect(await bodyOf(response)).toEqual({
    error: "invalid_client_metadata",
    error_description: "too many new clients; try again later",
  });
});
