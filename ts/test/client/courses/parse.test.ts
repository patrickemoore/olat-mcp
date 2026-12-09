import { expect, test } from "vitest";
import { nodeType } from "../../../src/client/courses/menu.ts";
import { parseCourses, parseTree } from "../../../src/client/courses/parse.ts";
import { coursePage, fixture, LEAF } from "../helpers.ts";

test("courses", () => {
  const courses = parseCourses(fixture("courses.html"));
  expect(courses.map((c) => [c.key, c.reference, c.semester])).toEqual([
    ["1001", "03VU00TEST01", "HS 2026"],
    ["1002", "03VU00TEST02", "HS 2026"],
  ]);
  expect(courses[0]?.title).toBe("26HS Example Course on Algorithms (L+E)");
});

test("collapsed tree", () => {
  const nodes = parseTree(coursePage());
  expect(nodes.map((n) => [n.id, n.type, n.depth, n.parentId])).toEqual([
    ["10", "course", 0, null],
    ["11", "page", 1, "10"],
    ["12", "structure", 1, "10"],
    ["13", "folder", 1, "10"],
    ["14", "forum", 1, "10"],
  ]);
  expect(nodes.map((n) => n.hasChildren)).toEqual([true, false, true, false, false]);
  expect(nodes[0]?.title).toBe("26HS Example Course on Algorithms (L+E)");
  expect(nodes[2]?.title).toBe("Project");
  expect(nodes[1]?.title).toBe("Course Information"); // the label, not the description in title=
});

test("expanded tree", () => {
  const nodes = parseTree(coursePage("", true));
  const children = nodes.filter((n) => n.parentId === "12");
  expect(children.map((n) => [n.id, n.type, n.depth, n.parentId])).toEqual([
    ["21", "page", 2, "12"],
    ["22", "task", 2, "12"],
  ]);
});

test("tree entry without link", () => {
  const nodes = parseTree("<div class='o_tree'><ul><li data-nodeid='5'>x</li></ul></div>");
  expect(nodes.map((n) => [n.id, n.title, n.type])).toEqual([["5", "", ""]]);
});

test("document node", () => {
  const nodes = parseTree(
    `<div class='o_tree'><ul>${LEAF("6", "o_filetype_file", "Syllabus")}</ul></div>`,
  );
  expect(nodes.map((n) => [n.title, n.type])).toEqual([["Syllabus", "document"]]);
});

test("unknown icons have no type", () => {
  const icon = parseTree(`<ul class='o_tree'>${LEAF("7", "o_constructor_icon", "x")}</ul>`);
  expect(icon[0]?.type).toBe("");
  expect(nodeType(null)).toBe("");
});
