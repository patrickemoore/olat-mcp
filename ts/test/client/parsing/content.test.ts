import { expect, test } from "vitest";
import { isFolderPage, parseNodeContent } from "../../../src/client/parsing/content.ts";
import { coursePage, fixture } from "../helpers.ts";

const BASE = "https://lms.uzh.ch/auth/RepositoryEntry/1001/CourseNode/11";

test("strips chrome and keeps iframes", () => {
  const html = coursePage(
    "<div class='o_toolbar'>Tools</div><h2>Info</h2><p>Read <a href='/x'>this</a>.</p>" +
      "<iframe src='/m/abc/page.html'></iframe><iframe></iframe><iframe src=''></iframe>",
  );
  const content = parseNodeContent(html, BASE);
  expect(content.title).toBe("26HS Example Course on Algorithms (L+E)");
  expect(content.markdown).toBe("## Info\n\nRead [this](https://lms.uzh.ch/x).");
  expect(content.embedded).toEqual(["/m/abc/page.html"]);
  expect(content.isFolder).toBe(false);
  expect(isFolderPage(html)).toBe(false);
});

test("without main area", () => {
  const content = parseNodeContent("<html><title>T</title></html>", BASE);
  expect(content).toEqual({ title: "T", markdown: "", embedded: [], isFolder: false });
  expect(isFolderPage("<html></html>")).toBe(false);
});

test("markdown conversion", () => {
  const page = `<div id='o_main_center_content_inner'>${fixture("page.html")}</div>`;
  const { markdown } = parseNodeContent(page, "https://lms.uzh.ch/m/abc/page.html");
  expect(markdown).toBe(
    "# Welcome\n\n" +
      "This course covers **graphs** and *search*. See the " +
      "[intro slides](https://lms.uzh.ch/m/abc/slides/intro.pdf).\n\n" +
      "- Lecture on Mondays\n- Exercises\n  1. Sheet 1\n\n" +
      "| Week | Topic |\n| 1 | Graphs \\| trees |\n\n" +
      "Line\nbreak [image: diagram] nothing",
  );
});
