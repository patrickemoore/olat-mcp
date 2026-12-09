/**
 * Read-only client for the OLAT web UI at lms.uzh.ch.
 *
 * ```ts
 * const olat = await OlatClient.open(source);
 * const courses = await olat.listCourses();
 * await olat.close();
 * ```
 */

export type { Assessment } from "./assessment/api.ts";
export { ASSESSABLE } from "./assessment/api.ts";
export type { Result, Step } from "./assessment/parse.ts";
export { SignInError, verify } from "./auth/verify.ts";
export { nodeUrl } from "./base.ts";
export { OlatClient } from "./client.ts";
export { NODE_TYPES } from "./courses/menu.ts";
export type { Course, TreeNode } from "./courses/parse.ts";
export {
  NotFoundError,
  OlatError,
  ReadOnlyViolationError,
  SessionExpiredError,
  ValueError,
} from "./errors.ts";
export type { ComponentEvent, FormEvent, UiEvent } from "./events.ts";
export { checkFeedUrl } from "./feeds/api.ts";
export type { CalendarEvent } from "./feeds/ical.ts";
export type { FeedItem } from "./feeds/rss.ts";
export type { FolderEntry } from "./folders/parse.ts";
export type { Thread } from "./forums/api.ts";
export type { ForumPost, ForumThread } from "./forums/parse.ts";
export type { Clock } from "./pacing.ts";
export type { NodeContent } from "./parsing/content.ts";
export { zurichIso } from "./parsing/dates.ts";
export { BASE_URL } from "./safety.ts";
export type { BrowserCookie, Cookie, SessionSource, SessionState } from "./session.ts";
export { cookie, newSession, OLAT_HOST, sessionFromBrowserCookies } from "./session.ts";
export { sessionFromJson, sessionToJson } from "./session-json.ts";
export type { FileContent, ReadOptions } from "./transfer.ts";
export type { ClientOptions, FetchFn } from "./transport.ts";
