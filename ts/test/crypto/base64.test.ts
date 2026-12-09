import { expect, test } from "vitest";
import {
  fromBase64Url,
  fromUtf8,
  randomToken,
  toBase64Url,
  utf8,
} from "../../src/crypto/base64.ts";

test("base64url round trip without padding", () => {
  const bytes = new Uint8Array([251, 255, 0, 1]);
  expect(toBase64Url(bytes)).toBe("-_8AAQ");
  expect(fromBase64Url("-_8AAQ")).toEqual(bytes);
  expect(fromBase64Url("-_8AAQ==")).toEqual(bytes);
});

test("invalid base64url is null", () => {
  expect(fromBase64Url("a+b")).toBeNull();
  expect(fromBase64Url("abcde")).toBeNull();
});

test("UTF-8 and random tokens", () => {
  expect(fromUtf8(utf8("é"))).toBe("é");
  expect(() => fromUtf8(new Uint8Array([0xff]))).toThrow();
  expect(randomToken(24)).toHaveLength(32);
});
