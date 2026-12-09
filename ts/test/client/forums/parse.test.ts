import { expect, test } from "vitest";
import { parseForumPosts, parseForumThreads } from "../../../src/client/forums/parse.ts";
import { fixture } from "../helpers.ts";

test("forum threads", () => {
  const [first, second] = parseForumThreads(fixture("forum.html"));
  expect([first?.title, first?.author, first?.posts, first?.unread]).toEqual([
    "Exam dates",
    "Example, Tutor",
    3,
    2,
  ]);
  expect(first?.lastModified).toBe("12/9/2026, 8:08 AM");
  expect(first?.openEvent).toEqual({
    kind: "form",
    formId: "ofo_300",
    dispatchUri: "o_fi301",
    dispatchEvent: "2",
    params: { select: "0" },
  });
  expect([second?.index, second?.unread, second?.openEvent]).toEqual([1, 0, null]);
});

test("no forum", () => {
  expect(parseForumThreads("<p>nothing</p>")).toEqual([]);
});

test("forum posts", () => {
  const posts = parseForumPosts(fixture("thread.html"), "https://lms.uzh.ch/");
  expect(posts.map((p) => [p.title, p.author, p.date])).toEqual([
    ["Exam dates", "Example, Tutor", "12/9/2026, 8:07 AM"],
    ["Re: Exam dates", "Example, Student", "12/9/2026, 9:00 AM"],
  ]);
  expect(posts[0]?.markdown).toBe("The exam is on **15 January**.");
  expect(posts[1]?.markdown).toBe("");
  const undated = parseForumPosts(
    "<div class='o_forum_message'><div class='o_date'>today</div></div>",
    "",
  );
  expect(undated[0]?.date).toBe("today");
});
