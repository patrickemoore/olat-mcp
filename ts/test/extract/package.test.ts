import { expect, test } from "vitest";
import { limits, Package } from "../../src/extract/package.ts";
import { pack } from "./samples.ts";

const big = "<w:p>x</w:p>".repeat(100_000);

test("reads stored and deflated parts", () => {
  expect(new Package(pack({ a: "stored" }, true)).read("a")).toBe("stored");
  expect(new Package(pack({ a: big })).read("a")).toBe(big);
  expect(new Package(pack({ a: "x", b: "y" })).names).toEqual(["a", "b"]);
});

test("stops inflating a part whose size field lies", () => {
  const data = pack({ a: big });
  setSize(data, 4);
  const saved = limits.maxXmlBytes;
  limits.maxXmlBytes = 1000;
  try {
    expect(new Package(data).read("a")).toHaveLength(1001);
  } finally {
    limits.maxXmlBytes = saved;
  }
});

test("refuses broken packages", () => {
  const unknownMethod = pack({ a: "x" }, true);
  unknownMethod[directory(unknownMethod) + 10] = 12;
  expect(() => new Package(unknownMethod).read("a")).toThrow("not a readable Office file");

  const noLocalHeader = pack({ a: "x" }, true);
  noLocalHeader[0] = 0;
  expect(() => new Package(noLocalHeader).read("a")).toThrow("not a readable Office file");

  const corrupt = pack({ a: big });
  corrupt.fill(0xff, 40, 200);
  expect(() => new Package(corrupt).read("a")).toThrow("not a readable Office file");

  const badDirectory = pack({ a: "x" });
  badDirectory[directory(badDirectory)] = 0;
  expect(() => new Package(badDirectory)).toThrow("not a readable Office file");
});

function directory(data: Uint8Array): number {
  const view = new DataView(data.buffer);
  return view.getUint32(data.length - 22 + 16, true);
}

function setSize(data: Uint8Array, size: number): void {
  new DataView(data.buffer).setUint32(directory(data) + 24, size, true);
}
