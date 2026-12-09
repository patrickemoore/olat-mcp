import { expect, test } from "vitest";
import { METADATA_TOKEN_URL, metadataToken } from "../../src/storage/google-token.ts";

test("tokens are fetched from the metadata server and cached", async () => {
  const urls: string[] = [];
  let now = 0;
  const fetcher = (async (url: string, init: RequestInit) => {
    urls.push(url);
    expect(new Headers(init.headers).get("Metadata-Flavor")).toBe("Google");
    return Response.json({ access_token: `t${urls.length}`, expires_in: 3600 });
  }) as unknown as typeof fetch;
  const token = metadataToken(fetcher, () => now);
  expect(await token()).toBe("t1");
  expect(await token()).toBe("t1");
  now = 3540_000;
  expect(await token()).toBe("t2");
  expect(urls).toEqual([METADATA_TOKEN_URL, METADATA_TOKEN_URL]);
});

test("a failing metadata server is an error", async () => {
  const fetcher = (async () => new Response("", { status: 500 })) as unknown as typeof fetch;
  await expect(metadataToken(fetcher)()).rejects.toThrow("HTTP 500");
});
