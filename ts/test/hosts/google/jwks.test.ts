import { expect, test } from "vitest";
import { GOOGLE_CERTS, jwksKeys } from "../../../src/hosts/google/jwks.ts";
import { jwks, KID } from "../../support/google.ts";

test("keys are fetched once and refetched for unknown ids or after an hour", async () => {
  const urls: string[] = [];
  let now = 0;
  const fetcher = (async (url: string) => {
    urls.push(url);
    return Response.json(await jwks());
  }) as unknown as typeof fetch;
  const keys = jwksKeys(GOOGLE_CERTS, fetcher, () => now);
  expect(await keys(KID)).not.toBeNull();
  expect(await keys(KID)).not.toBeNull();
  expect(urls).toHaveLength(1);
  expect(await keys("unknown")).toBeNull();
  now = 3600_000;
  await keys(KID);
  expect(urls).toEqual([GOOGLE_CERTS, GOOGLE_CERTS, GOOGLE_CERTS]);
});

test("a failing key server is an error", async () => {
  const fetcher = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
  await expect(jwksKeys(GOOGLE_CERTS, fetcher)(KID)).rejects.toThrow("HTTP 503");
  expect(jwksKeys()).toBeTypeOf("function");
});
