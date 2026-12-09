import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createProject,
  findProject,
  newProjectId,
  projectNumber,
} from "../../setup/js/steps/project.js";
import { FakeWeb } from "./fake_google.js";

const CRM = "https://cloudresourcemanager.googleapis.com/v3";

test("findProject picks the newest olat-mcp project", async () => {
  const projects = [
    { projectId: "olat-mcp-old", name: "projects/1", createTime: "2026-01-01" },
    { projectId: "homework", name: "projects/2", createTime: "2026-12-01" },
    { projectId: "olat-mcp-new", name: "projects/3", createTime: "2026-06-01" },
    { projectId: "olat-mcp-undated", name: "projects/4" },
  ];
  const web = new FakeWeb({ [`GET ${CRM}/projects:search`]: { body: { projects } } });
  assert.equal((await findProject(web.google()))?.projectId, "olat-mcp-new");
});

test("findProject finds nothing in an empty account", async () => {
  const web = new FakeWeb({ [`GET ${CRM}/projects:search`]: { body: {} } });
  assert.equal(await findProject(web.google()), undefined);
});

test("createProject waits for the operation", async () => {
  const project = { projectId: "olat-mcp-abc123", name: "projects/77" };
  const web = new FakeWeb({
    [`POST ${CRM}/projects`]: { body: { name: "operations/cp.1" } },
    [`GET ${CRM}/operations/cp.1`]: {
      body: { name: "operations/cp.1", done: true, response: project },
    },
  });
  assert.deepEqual(await createProject(web.google(), "olat-mcp-abc123"), project);
  assert.deepEqual(web.calls[0]?.body, { projectId: "olat-mcp-abc123", displayName: "olat-mcp" });
});

test("project ids and numbers", () => {
  assert.equal(
    newProjectId(() => 0),
    "olat-mcp-aaaaaa",
  );
  assert.match(newProjectId(), /^olat-mcp-[a-z0-9]{6}$/);
  assert.equal(projectNumber({ projectId: "p", name: "projects/123" }), "123");
});
