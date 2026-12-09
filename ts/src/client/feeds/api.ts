/** Feed calls: finding the personal RSS feed, and reading the RSS and iCal feeds. */

import { COURSES_PATH } from "../base.ts";
import { commandHtml } from "../commands.ts";
import { OlatError, ValueError } from "../errors.ts";
import { type ComponentEvent, parseEvent } from "../events.ts";
import type { OlatHttp } from "../http.ts";
import { type CalendarEvent, parseIcal } from "./ical.ts";
import { type FeedItem, parseRss } from "./rss.ts";

const FEED_URL = /^https:\/\/lms\.uzh\.ch\/(rss\/personal|ical)\//;
const RSS_URL = /https:\/\/lms\.uzh\.ch\/rss\/personal\/[^"'\s<\\]+/;
const RSS_TAB = "2"; // third tab on the subscriptions page: "RSS news feed"

/** ``url`` if it is an OLAT token feed, else raise {@link ValueError}. */
export function checkFeedUrl(url: string): string {
  if (!FEED_URL.test(url)) {
    throw new ValueError("not an OLAT RSS or iCal feed URL");
  }
  return url;
}

/** Look up the personal RSS feed URL on the subscriptions page. */
export async function findNewsFeedUrl(http: OlatHttp): Promise<string> {
  const courses = await http.getPage(COURSES_PATH);
  const home = /\/auth\/HomeSite\/(\d+)/.exec(courses.html);
  if (!home) {
    throw new OlatError("could not find the user's home page link");
  }
  const { html } = await http.getPage(`/auth/HomeSite/${home[1]}/notifications/0`);
  const commands = await http.postEvent(html, rssTab(html));
  const found = RSS_URL.exec(commandHtml(commands));
  if (!found) {
    throw new OlatError("OLAT did not show a personal RSS feed URL");
  }
  return found[0];
}

/** Items of the personal subscription news feed. */
export async function news(http: OlatHttp, feedUrl: string): Promise<FeedItem[]> {
  return parseRss((await http.getResource(checkFeedUrl(feedUrl))).text);
}

/** Events of an OLAT iCal feed. */
export async function calendar(http: OlatHttp, feedUrl: string): Promise<CalendarEvent[]> {
  return parseIcal((await http.getResource(checkFeedUrl(feedUrl))).text);
}

function rssTab(html: string): ComponentEvent {
  for (const match of html.matchAll(/o_XHREvent\([^)]*'taid','\d+'[^)]*\)/g)) {
    const event = parseEvent(match[0]);
    if (event?.kind === "component" && event.params.taid === RSS_TAB) {
      return event;
    }
  }
  throw new OlatError("could not find the RSS tab on the subscriptions page");
}
