/** Forum threads and news as the tools return them. */
import { z } from "zod";

/** A row of a forum's thread list. */
export const ThreadSummary = z.object({
  index: z.number().int(),
  title: z.string(),
  author: z.string(),
  last_modified: z.string(),
  posts: z.number().int(),
  unread: z.number().int(),
});

/** One message in a forum thread. */
export const Post = z.object({
  title: z.string(),
  author: z.string(),
  date: z.string(),
  markdown: z.string(),
});

/** An opened forum thread. */
export const ForumThread = z.object({ url: z.string(), posts: z.array(Post) });

/** One entry of the subscription news feed. */
export const NewsItem = z.object({
  title: z.string(),
  link: z.string(),
  published: z.string().nullable(),
  text: z.string(),
});
