import { expect, test } from "vitest";
import { Sealer } from "../../src/auth/seal.ts";
import { utf8 } from "../../src/crypto/base64.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";
import { KEY } from "../support/owner-server.ts";

test("sealed values expire and keep their kind", async () => {
  const keys = await deriveKeys(utf8(KEY));
  const clock = { now: 1_000_000_000 };
  const sealer = new Sealer(keys.tokens, () => clock.now);
  const code = await sealer.seal("code", { client_id: "c" });
  const claims = await sealer.unseal("code", code);
  expect(claims?.client_id).toBe("c");
  expect(claims?.exp).toBe(1_000_000 + 300);
  expect(await sealer.unseal("access", code)).toBeNull();
  expect(await new Sealer(keys.clients, () => clock.now).unseal("code", code)).toBeNull();
  clock.now += 301_000;
  expect(await sealer.unseal("code", code)).toBeNull();
});

test("each sealed value is unique", async () => {
  const sealer = new Sealer((await deriveKeys(utf8(KEY))).tokens);
  expect(await sealer.seal("ticket", {})).not.toBe(await sealer.seal("ticket", {}));
});
