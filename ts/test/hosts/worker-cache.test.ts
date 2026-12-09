import { afterEach, expect, test, vi } from "vitest";
import { CacheApiTexts, defaultCache } from "../../src/hosts/worker-cache.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function fakeCache() {
  const entries = new Map<string, Response>();
  return {
    entries,
    match: async (url: string) => entries.get(url)?.clone(),
    put: async (url: string, response: Response) => {
      entries.set(url, response);
    },
  } as unknown as Cache & { entries: Map<string, Response> };
}

test("texts go to the Cache API under hashed keys that expire", async () => {
  const cache = fakeCache();
  const texts = new CacheApiTexts(() => cache);
  expect(await texts.get("a.pdf")).toBeNull();
  await texts.put("a.pdf", "text");
  expect(await texts.get("a.pdf")).toBe("text");
  const [url] = cache.entries.keys();
  expect(url).toMatch(/^https:\/\/olat-mcp\.invalid\/texts\/[0-9a-f]{64}$/);
  expect(cache.entries.get(url ?? "")?.headers.get("cache-control")).toBe("max-age=600");
});

test("the default cache is the Worker's", () => {
  const cache = fakeCache();
  vi.stubGlobal("caches", { default: cache });
  expect(defaultCache()).toBe(cache);
  expect(new CacheApiTexts()).toBeInstanceOf(CacheApiTexts);
});
