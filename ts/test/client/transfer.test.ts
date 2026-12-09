import { expect, test } from "vitest";
import { OlatHttp } from "../../src/client/http.ts";
import { attachmentName, fetchFile } from "../../src/client/transfer.ts";
import { FakeOlat, reply, signedIn } from "./helpers.ts";

test.each([
  ["attachment; filename*=UTF-8''Unit%C3%A0%201.pdf", "Unità 1.pdf"],
  ["attachment; filename*=UTF-8''bad%E0.pdf", "bad%E0.pdf"],
  ['attachment; filename="notes.txt"', "notes.txt"],
  ["attachment; filename=plain.csv; size=3", "plain.csv"],
  ["inline", null],
])("attachment name of %s", (header, name) => {
  expect(attachmentName(header)).toBe(name);
});

test("fetches a file within the limit, streaming", async () => {
  const olat = new FakeOlat();
  const stream = () =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.enqueue(new Uint8Array([3]));
        controller.close();
      },
    });
  const disposition = { "content-disposition": 'attachment; filename="a.bin"' };
  olat.on("GET", "/m/a", () => new Response(stream(), { headers: disposition }));
  olat.on("GET", "/m/empty", reply(null));
  const http = new OlatHttp(signedIn(), { fetch: olat.fetch, minIntervalMs: 0 });
  expect(await fetchFile(http, "/m/a", 3)).toEqual({
    data: new Uint8Array([1, 2, 3]),
    name: "a.bin",
  });
  await expect(fetchFile(http, "/m/a", 2)).rejects.toThrow("a.bin is larger than 2 bytes");
  expect(await fetchFile(http, "/m/empty", 2)).toEqual({ data: new Uint8Array(), name: null });
});
