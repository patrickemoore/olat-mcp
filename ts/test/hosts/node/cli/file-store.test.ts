import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { FileStore } from "../../../../src/hosts/node/cli/file-store.ts";

async function folder(): Promise<string> {
  return mkdtemp(join(tmpdir(), "olat-mcp-store-"));
}

test("keeps values in one file only its owner can read", async () => {
  const path = join(await folder(), "nested", "state.json");
  const store = new FileStore(path);
  expect(await store.get("a")).toBeNull();
  await store.put("a", "1");
  await store.put("b", "2");
  await store.delete("a");
  expect(await store.get("a")).toBeNull();
  expect(await store.get("b")).toBe("2");
  expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ b: "2" });
  if (process.platform !== "win32") {
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect((await stat(join(path, ".."))).mode & 0o777).toBe(0o700);
  }
});

test("refuses a file that is not a JSON object", async () => {
  const path = join(await folder(), "state.json");
  await writeFile(path, "[1]");
  await expect(new FileStore(path).get("a")).rejects.toThrow("is not an olat-mcp state file");
});

test("passes on errors other than a missing file", async () => {
  const path = join(await folder(), "state.json");
  await mkdir(path);
  await expect(new FileStore(path).get("a")).rejects.toThrow(/EISDIR/);
});
