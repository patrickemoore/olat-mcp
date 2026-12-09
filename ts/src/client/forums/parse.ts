/** Parsers for a forum's thread table and an open thread's posts. */

import type { HTMLElement } from "node-html-parser";
import type { FormEvent } from "../events.ts";
import { parseHtml, text } from "../parsing/html.ts";
import { toMarkdown } from "../parsing/markdown.ts";
import { columns, formEvent, number } from "../parsing/text.ts";

/** A row of a forum's thread table. */
export interface ForumThread {
  index: number;
  title: string;
  author: string;
  lastModified: string;
  posts: number;
  unread: number;
  openEvent: FormEvent | null;
}

/** One message in a forum thread. */
export interface ForumPost {
  title: string;
  author: string;
  date: string;
  markdown: string;
}

/** Parse the thread table of a forum node. */
export function parseForumThreads(html: string): ForumThread[] {
  const table = parseHtml(html).querySelector("table:has(th.o_col_thread)");
  if (!table) {
    return [];
  }
  return table.querySelectorAll("tbody tr").map((row, i) => thread(i, columns(table, row)));
}

function thread(index: number, cells: Map<string, HTMLElement>): ForumThread {
  const title = cells.get("o_col_thread");
  return {
    index,
    title: text(title),
    author: text(cells.get("o_col_creator")),
    lastModified: text(cells.get("o_col_lastModified")),
    posts: number(text(cells.get("o_col_totalMessages"))),
    unread: number(text(cells.get("o_col_unreadMessages"))),
    openEvent: formEvent(title?.querySelector("a")),
  };
}

/** Parse the messages of an open forum thread. */
export function parseForumPosts(html: string, baseUrl: string): ForumPost[] {
  return parseHtml(html)
    .querySelectorAll(".o_forum_message")
    .map((message) => post(message, baseUrl));
}

function post(message: HTMLElement, baseUrl: string): ForumPost {
  const body = message.querySelector(".o_forum_message_body");
  const date = text(message.querySelector(".o_date"));
  return {
    title: text(message.querySelector(".o_forum_message_title")),
    author: text(message.querySelector(".o_author")),
    date: (date.startsWith("Created on ") ? date.slice("Created on ".length) : date).trim(),
    markdown: body ? toMarkdown(body, baseUrl) : "",
  };
}
