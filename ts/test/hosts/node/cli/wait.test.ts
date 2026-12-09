import { expect, test } from "vitest";
import {
  type ContextLike,
  isOlatPage,
  type PageLike,
  SIGNED_IN_JS,
  waitUntilSignedIn,
} from "../../../../src/hosts/node/cli/wait.ts";

function page(url: string, answer: () => unknown): PageLike {
  return { url: () => url, evaluate: async () => answer() };
}

test("isOlatPage", () => {
  expect(isOlatPage("https://lms.uzh.ch/auth/MyCoursesSite/0")).toBe(true);
  expect(isOlatPage("https://lms.uzh.ch/dmz/")).toBe(false);
  expect(isOlatPage("https://login.eduid.ch/")).toBe(false);
});

test("returns once a tab shows a signed-in OLAT page", async () => {
  let polls = 0;
  const expressions: string[] = [];
  const olat: PageLike = {
    url: () => "https://lms.uzh.ch/auth/MyCoursesSite/0",
    evaluate: async (expression) => {
      expressions.push(expression);
      polls++;
      if (polls === 1) {
        throw new Error("navigating");
      }
      return polls > 2;
    },
  };
  const context: ContextLike = { pages: () => [page("https://login.eduid.ch/", () => true), olat] };
  await waitUntilSignedIn(context, 60_000, 0);
  expect(polls).toBe(3);
  expect(expressions[0]).toBe(SIGNED_IN_JS);
});

test("fails when every tab is closed", async () => {
  await expect(waitUntilSignedIn({ pages: () => [] }, 1000, 0)).rejects.toThrow(
    "the browser window was closed before sign-in finished",
  );
});

test("fails after the timeout", async () => {
  let now = 0;
  const context = { pages: () => [page("https://login.eduid.ch/", () => false)] };
  const clock = () => (now += 400);
  await expect(waitUntilSignedIn(context, 1000, 0, clock)).rejects.toThrow(
    "not signed in after 1 seconds",
  );
});
