import { expect, test } from "vitest";
import { downloadEvent } from "../../../src/client/documents/api.ts";
import { NotFoundError } from "../../../src/client/index.ts";
import { commands, coursePage, openClient, reply } from "../helpers.ts";

const NODE = "/auth/RepositoryEntry/1001/CourseNode/30";
const BUTTON =
  "<a onclick=\"o_XHREvent('/auth/1:3/',true,true,'cid','run.download'); return false;\">Download</a>";

test("download event ignores other buttons", () => {
  const other = "<a onclick=\"o_XHREvent('/auth/1/',true,true,'cid','run.download2')\">x</a>";
  expect(downloadEvent(other)).toBeNull();
  expect(downloadEvent("<p>no buttons</p>")).toBeNull();
  expect(downloadEvent(BUTTON)?.url).toBe("/auth/1:3/");
});

test("read document", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", NODE, reply(coursePage(BUTTON)));
  olat.on("POST", "/auth/1:3/", commands("", "/m/doc/"));
  const disposition = { "content-disposition": "attachment; filename*=UTF-8''Syllabus%202026.pdf" };
  olat.on("GET", "/m/doc/", reply("%PDF", { headers: disposition }), reply("%PDF"));
  const file = await client.readDocument("1001", "30");
  expect(file.name).toBe("Syllabus 2026.pdf");
  expect(file.data).toHaveLength(4);
  expect((await client.readDocument("1001", "30")).name).toBe("node 30");
  await expect(client.readDocument("1001", "30", { maxBytes: 1 })).rejects.toThrow(
    /larger than 1 bytes/,
  );
});

test("read document refusals", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", NODE, reply(coursePage("<p>Just text</p>")));
  await expect(client.readDocument("1001", "30")).rejects.toThrow(NotFoundError);
  olat.on("GET", NODE, reply(coursePage(BUTTON)));
  olat.on("POST", "/auth/1:3/", commands());
  await expect(client.readDocument("1001", "30")).rejects.toThrow(
    "OLAT did not hand out a download link",
  );
});
