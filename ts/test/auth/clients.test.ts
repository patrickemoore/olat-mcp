import { expect, test } from "vitest";
import {
  type ClientInfo,
  ClientRegistry,
  MAX_REGISTRATIONS,
  REGISTRATION_WINDOW,
  RegistrationError,
} from "../../src/auth/clients.ts";
import { utf8 } from "../../src/crypto/base64.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { KEY, REDIRECT } from "../support/owner-server.ts";

const SECRET = "s3cret-value";
const keys = await deriveKeys(utf8(KEY));

function client(clientId = "abc-123", secret?: string): ClientInfo {
  const info: ClientInfo = {
    client_id: clientId,
    redirect_uris: [REDIRECT],
    token_endpoint_auth_method: secret ? "client_secret_post" : "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  };
  return secret ? { ...info, client_secret: secret } : info;
}

test("a public client is stored as JSON and survives a restart", async () => {
  const store = new MemoryStore();
  await new ClientRegistry(store, keys.clients).register(client());
  expect(Object.keys(JSON.parse((await store.get("client:abc-123")) ?? ""))).toEqual(["json"]);
  expect(await new ClientRegistry(store, keys.clients).get("abc-123")).toEqual(client());
});

test("a client with a secret is encrypted", async () => {
  const store = new MemoryStore();
  const registry = new ClientRegistry(store, keys.clients);
  await registry.register(client("abc-123", SECRET));
  const stored = (await store.get("client:abc-123")) ?? "";
  expect(Object.keys(JSON.parse(stored))).toEqual(["ciphertext"]);
  expect(stored).not.toContain(SECRET);
  expect(await registry.get("abc-123")).toEqual(client("abc-123", SECRET));
  expect(await new ClientRegistry(store, keys.clients).get("abc-123")).toEqual(
    client("abc-123", SECRET),
  );
  const rotated = await deriveKeys(utf8(`${KEY}-rotated`));
  expect(await new ClientRegistry(store, rotated.clients).get("abc-123")).toBeNull();
});

test("unknown or unsafe ids", async () => {
  const store = new MemoryStore();
  const registry = new ClientRegistry(store, keys.clients);
  expect(await registry.get("nobody")).toBeNull();
  await store.put("client:../session", JSON.stringify({ json: "{}" }));
  expect(await registry.get("../session")).toBeNull();
  await expect(registry.register(client("a/b"))).rejects.toThrow("URL-safe");
});

test("registrations are rate limited", async () => {
  const clock = { now: 1_000_000 };
  const store = new MemoryStore(() => clock.now);
  const registry = new ClientRegistry(store, keys.clients, () => clock.now);
  for (let n = 0; n < MAX_REGISTRATIONS; n++) {
    await registry.register(client(`c${n}`));
  }
  await expect(registry.register(client(`c${MAX_REGISTRATIONS}`))).rejects.toThrow(
    RegistrationError,
  );
  expect(await store.get(`client:c${MAX_REGISTRATIONS}`)).toBeNull();
  clock.now += REGISTRATION_WINDOW * 1000;
  await registry.register(client(`c${MAX_REGISTRATIONS}`));
});
