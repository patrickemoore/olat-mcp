/** The read-only OLAT client: one object with a method for each thing it can read. */

import { type Assessment, assessment } from "./assessment/api.ts";
import { ClientBase, DEFAULT_MAX_DOWNLOAD, openHttp } from "./base.ts";
import { findCourse, listCourses, readNode } from "./courses/api.ts";
import type { Course, TreeNode } from "./courses/parse.ts";
import { courseTree } from "./courses/tree.ts";
import { readDocument } from "./documents/api.ts";
import { calendar, findNewsFeedUrl, news } from "./feeds/api.ts";
import type { CalendarEvent } from "./feeds/ical.ts";
import type { FeedItem } from "./feeds/rss.ts";
import { listFolder, readFile } from "./folders/api.ts";
import type { FolderEntry } from "./folders/parse.ts";
import { forumThreads, readThread, type Thread } from "./forums/api.ts";
import type { ForumThread } from "./forums/parse.ts";
import type { NodeContent } from "./parsing/content.ts";
import type { SessionSource } from "./session.ts";
import type { FileContent, ReadOptions } from "./transfer.ts";
import type { ClientOptions } from "./transport.ts";

/** Read-only OLAT client for the user whose session is in the given source. */
export class OlatClient extends ClientBase {
  /** Open a client with the session in ``source``; raise SessionExpiredError if there is none. */
  static async open(source: SessionSource, options: ClientOptions = {}): Promise<OlatClient> {
    return new OlatClient(source, await openHttp(source, options));
  }

  /** Courses on the user's list: active ones, plus finished ones if asked. */
  listCourses(options: { includeFinished?: boolean } = {}): Promise<Course[]> {
    return listCourses(this.http, options.includeFinished ?? false);
  }

  /** Find a course by key, or by words that all appear in its title or reference. */
  findCourse(query: string): Promise<Course> {
    return findCourse(this.http, query);
  }

  /** The full course menu, collapsed branches included. */
  courseTree(course: string): Promise<TreeNode[]> {
    return courseTree(this.http, course);
  }

  /** Text of a course node as Markdown, with embedded single pages inlined. */
  readNode(course: string, node: string): Promise<NodeContent> {
    return readNode(this.http, course, node);
  }

  /** Files and subfolders at ``path`` inside a folder node. */
  listFolder(course: string, node: string, path = ""): Promise<FolderEntry[]> {
    return listFolder(this.http, course, node, path);
  }

  /** The name and bytes of the file at ``path`` in a folder node, held only in memory. */
  readFile(
    course: string,
    node: string,
    path: string,
    options: ReadOptions = {},
  ): Promise<FileContent> {
    return readFile(this.http, course, node, path, options.maxBytes ?? DEFAULT_MAX_DOWNLOAD);
  }

  /** The file name and bytes of a document node's file, held only in memory. */
  readDocument(course: string, node: string, options: ReadOptions = {}): Promise<FileContent> {
    return readDocument(this.http, course, node, options.maxBytes ?? DEFAULT_MAX_DOWNLOAD);
  }

  /** Threads of a forum node, newest activity first. */
  forumThreads(course: string, node: string): Promise<ForumThread[]> {
    return forumThreads(this.http, course, node);
  }

  /** Posts of the thread at row ``index`` of {@link forumThreads}; OLAT marks it read. */
  readThread(course: string, node: string, index: number): Promise<Thread> {
    return readThread(this.http, course, node, index);
  }

  /** Look up the personal RSS feed URL on the subscriptions page. */
  findNewsFeedUrl(): Promise<string> {
    return findNewsFeedUrl(this.http);
  }

  /** Items of the personal subscription news feed. */
  news(feedUrl: string): Promise<FeedItem[]> {
    return news(this.http, feedUrl);
  }

  /** Events of an OLAT iCal feed. */
  calendar(feedUrl: string): Promise<CalendarEvent[]> {
    return calendar(this.http, feedUrl);
  }

  /** The task steps (with deadlines) and the performance summary of a node. */
  assessment(course: string, node: string): Promise<Assessment> {
    return assessment(this.http, course, node);
  }
}
