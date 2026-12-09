import { expect, test } from "vitest";
import { parseHtml } from "../../../src/client/parsing/html.ts";
import { toMarkdown } from "../../../src/client/parsing/markdown.ts";

const md = (html: string): string => toMarkdown(parseHtml(html), "https://lms.uzh.ch/a/");

test("marks without text and links without targets stay plain", () => {
  expect(md("<p><b> </b>x<i class='o_icon'></i></p>")).toBe("x");
  expect(md("<a href='#top'>top</a> <a href=''>empty</a> <a href='/y'> </a>")).toBe("top empty");
  expect(md("<a href='http://[bad'>odd</a>")).toBe("[odd](http://[bad)");
});

test("pre blocks keep their markup converted, comments and forms vanish", () => {
  expect(md("<pre><code>x = 1</code></pre><!-- note --><form><input value='a'>b</form>")).toBe(
    "`x = 1`",
  );
  expect(md("<h6> Small </h6><blockquote>q</blockquote><span>&amp; more</span>")).toBe(
    "###### Small\n\nq\n\n& more",
  );
});
