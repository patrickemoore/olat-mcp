import { expect, test } from "vitest";
import type { FolderEntry, OlatClient } from "../../../src/client/index.ts";
import { files } from "../../../src/server/research/walk.ts";

const entry = (name: string, isFolder: boolean): FolderEntry => ({
  name,
  isFolder,
  type: "",
  size: "",
  createdBy: "",
  download: null,
});

function tree() {
  const loaded: string[] = [];
  const olat = {
    listFolder: async (_c: string, _n: string, path: string) => {
      loaded.push(path);
      return [entry("a.pdf", false), entry("sub", true)];
    },
  } as unknown as OlatClient;
  return { olat, loaded };
}

test("the walk stops at the depth and folder limits", async () => {
  const { olat, loaded } = tree();
  const found = await files(olat, "1", "2");
  expect(found.slice(0, 2)).toEqual(["a.pdf", "sub/a.pdf"]);
  expect(loaded.at(-1)).toBe("sub/sub/sub/sub");
  expect(await files(tree().olat, "1", "2", 2)).toEqual(["a.pdf", "sub/a.pdf"]);
});
