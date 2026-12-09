import { expect, test } from "vitest";
import { NotFoundError, OlatError, ReadOnlyViolationError } from "../../../src/client/index.ts";
import { commands, coursePage, fixture, openClient, reply } from "../helpers.ts";

const FOLDER = "/auth/RepositoryEntry/1001/CourseNode/13";
const POST = "/auth/1%3A2%3A4%3Aofo_200%3Afid/";

test("list folder", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", `${FOLDER}/path%3D~~Slides/0`, reply(coursePage(fixture("folder.html"))));
  const entries = await client.listFolder("1001", "13", "Slides");
  expect(entries.map((e) => e.name)).toEqual(["Slides", "sheet 1.pdf", "notes.txt"]);
  olat.on("GET", "/auth/RepositoryEntry/1001/CourseNode/14", reply(coursePage("<p>x</p>")));
  await expect(client.listFolder("1001", "14")).rejects.toThrow(NotFoundError);
});

test("read file", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", FOLDER, reply(coursePage(fixture("folder.html"))));
  olat.on("POST", POST, commands("", "/m/dl1/"));
  olat.on("GET", "/m/dl1/", reply(new Uint8Array(10).fill(120)));
  const file = await client.readFile("1001", "13", "/sheet 1.pdf");
  expect(file.name).toBe("sheet 1.pdf");
  expect(new TextDecoder().decode(file.data)).toBe("x".repeat(10));
  expect(olat.to("POST", POST)[0]?.body).toContain("download=1");
  await expect(client.readFile("1001", "13", "sheet 1.pdf", { maxBytes: 5 })).rejects.toThrow(
    /larger/,
  );
});

test("read file in a subfolder", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", `${FOLDER}/path%3D~~Slides/0`, reply(coursePage(fixture("folder.html"))));
  olat.on("POST", POST, commands("", "/m/dl1/"));
  olat.on("GET", "/m/dl1/", reply("abc"));
  expect((await client.readFile("1001", "13", "Slides/sheet 1.pdf")).data).toHaveLength(3);
});

test("read file refusals", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", FOLDER, reply(coursePage(fixture("folder.html"))));
  olat.on("POST", POST, commands());
  for (const missing of ["nope.pdf", "notes.txt", "Slides"]) {
    await expect(client.readFile("1001", "13", missing)).rejects.toThrow(NotFoundError);
  }
  await expect(client.readFile("1001", "13", "nope.pdf")).rejects.toThrow(
    "no downloadable file 'nope.pdf' in node 13",
  );
  await expect(client.readFile("1001", "13", "sheet 1.pdf")).rejects.toThrow(OlatError);
  await expect(client.readFile("1001", "13", "sheet 1.pdf")).rejects.toThrow(/download link/);
  olat.on("POST", POST, commands("", "https://evil.example/m/x"));
  await expect(client.readFile("1001", "13", "sheet 1.pdf")).rejects.toThrow(
    ReadOnlyViolationError,
  );
});
