import { expect, test } from "vitest";
import { checkFeedUrl } from "../../../src/client/feeds/api.ts";
import { OlatError, ValueError } from "../../../src/client/index.ts";
import { BASE, commands, fixture, openClient, reply } from "../helpers.ts";

const RSS = `${BASE}/rss/personal/someone/token123/olat.rss`;
const EMPTY = "<html><body></body></html>";
const NOTIFICATIONS = "/auth/HomeSite/4242/notifications/0";

test("news feed", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", "/auth/MyCoursesSite/0", reply(fixture("courses.html")));
  olat.on("GET", NOTIFICATIONS, reply(fixture("notifications.html")));
  olat.on("POST", "/auth/7:1:2:2:1/", commands(`<a href="${RSS}">x</a>`));
  expect(await client.findNewsFeedUrl()).toBe(RSS);
  expect(olat.to("POST", "/auth/7:1:2:2:1/")[0]?.body).toBe("taid=2&_csrf=csrf-noti");
  olat.on("GET", "/rss/personal/someone/token123/olat.rss", reply(fixture("feed.rss")));
  expect((await client.news(RSS))[0]?.title).toBe("New file in Materials");
  olat.on("GET", "/ical/user/someone/t.ics", reply(fixture("feed.ics")));
  const events = await client.calendar(`${BASE}/ical/user/someone/t.ics`);
  expect(events[0]?.summary).toBe("Lecture, week 1");
});

test("news feed lookup failures", async () => {
  const { client, olat } = await openClient();
  olat.on("GET", "/auth/MyCoursesSite/0", reply(EMPTY));
  await expect(client.findNewsFeedUrl()).rejects.toThrow(/home page/);
  olat.on("GET", "/auth/MyCoursesSite/0", reply(fixture("courses.html")));
  olat.on("GET", NOTIFICATIONS, reply(EMPTY));
  await expect(client.findNewsFeedUrl()).rejects.toThrow(/RSS tab/);
  olat.on("GET", NOTIFICATIONS, reply(fixture("notifications.html")));
  olat.on("POST", "/auth/7:1:2:2:1/", commands("<p>none</p>"));
  await expect(client.findNewsFeedUrl()).rejects.toThrow(OlatError);
  await expect(client.findNewsFeedUrl()).rejects.toThrow(/did not show/);
});

test.each(["https://lms.uzh.ch/rss/personal/u/t/olat.rss", "https://lms.uzh.ch/ical/user/u/t.ics"])(
  "feed url %s",
  (url) => {
    expect(checkFeedUrl(url)).toBe(url);
  },
);

test.each(["https://evil.example/rss/personal/x", "https://lms.uzh.ch/auth/1%3A2/"])(
  "rejects %s",
  async (url) => {
    expect(() => checkFeedUrl(url)).toThrow(ValueError);
    expect(() => checkFeedUrl(url)).toThrow("not an OLAT RSS or iCal feed URL");
    const { client } = await openClient();
    await expect(client.news(url)).rejects.toThrow(ValueError);
  },
);
