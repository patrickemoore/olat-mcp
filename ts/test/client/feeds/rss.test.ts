import { expect, test } from "vitest";
import { parseRss } from "../../../src/client/feeds/rss.ts";
import { fixture } from "../helpers.ts";

test("rss", () => {
  const [first, second] = parseRss(fixture("feed.rss"));
  expect(first?.title).toBe("New file in Materials");
  expect(first?.link).toBe("https://lms.uzh.ch/url/RepositoryEntry/1001/CourseNode/13");
  expect(first?.published).toEqual(new Date(Date.UTC(2026, 11, 8, 10)));
  expect(first?.text).toBe("sheet 2.pdf was added");
  expect([second?.published, second?.text]).toEqual([null, ""]);
});

test("cdata, character references and odd fields", () => {
  const xml =
    "<rss><channel><item><title><![CDATA[A & <b>]]> &#38; &#x3C; &bogus; &#x110000;</title>" +
    "<link/><pubDate>not a date</pubDate><description><![CDATA[<p>x</p>]]></description></item></channel></rss>";
  const [item] = parseRss(xml);
  expect(item?.title).toBe("A & <b> & < &bogus; &#x110000;");
  expect([item?.link, item?.published, item?.text]).toEqual(["", null, "x"]);
});
