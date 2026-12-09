/** Forum calls: a forum's threads and the posts of one thread. */

import { nodePath, nodeUrl } from "../base.ts";
import { commandHtml } from "../commands.ts";
import { NotFoundError } from "../errors.ts";
import type { OlatHttp } from "../http.ts";
import { BASE_URL } from "../safety.ts";
import { type ForumPost, type ForumThread, parseForumPosts, parseForumThreads } from "./parse.ts";

/** An open forum thread. */
export interface Thread {
  url: string;
  posts: ForumPost[];
}

/** Threads of a forum node, newest activity first. */
export async function forumThreads(
  http: OlatHttp,
  course: string,
  node: string,
): Promise<ForumThread[]> {
  const { html } = await http.getPage(nodePath(course, node));
  return parseForumThreads(html);
}

/**
 * Posts of the thread at row ``index`` of {@link forumThreads}.
 *
 * OLAT marks the thread as read for the user, as it does in the browser.
 */
export async function readThread(
  http: OlatHttp,
  course: string,
  node: string,
  index: number,
): Promise<Thread> {
  const { html } = await http.getPage(nodePath(course, node));
  const event = index >= 0 ? parseForumThreads(html)[index]?.openEvent : null;
  if (!event) {
    throw new NotFoundError(`no thread ${index} in forum ${node}`);
  }
  const commands = await http.postEvent(html, event);
  const url = commands.businessPath ? String(commands.businessPath) : nodeUrl(course, node);
  return { url, posts: parseForumPosts(commandHtml(commands), BASE_URL) };
}
