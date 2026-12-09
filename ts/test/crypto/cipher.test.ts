import { expect, test } from "vitest";
import { utf8 } from "../../src/crypto/base64.ts";
import { decrypt, encrypt } from "../../src/crypto/cipher.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";

const keys = await deriveKeys(utf8("k".repeat(32)));

test("encrypts and decrypts text", async () => {
  const sealed = await encrypt(keys.session, "hello é");
  expect(sealed).not.toContain("hello");
  expect(await decrypt(keys.session, sealed)).toBe("hello é");
  expect(await decrypt(keys.tokens, sealed)).toBeNull();
});

test("damaged or short values are null", async () => {
  expect(await decrypt(keys.session, "")).toBeNull();
  expect(await decrypt(keys.session, "not base64!")).toBeNull();
  expect(await decrypt(keys.session, "A".repeat(40))).toBeNull();
});
