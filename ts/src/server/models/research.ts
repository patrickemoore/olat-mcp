/**
 * The result shapes OpenAI documents for search and fetch, the tool pair ChatGPT's deep
 * research and company knowledge call. A non-empty ``url`` lets ChatGPT cite the OLAT page.
 */
import { z } from "zod";

/** One search result; pass ``id`` to fetch. */
export const SearchHit = z.object({ id: z.string(), title: z.string(), url: z.string() });

/** What search returns. */
export const SearchResults = z.object({ results: z.array(SearchHit) });

/** What fetch returns: the full text of a course outline, node, file or thread. */
export const Document = z.object({
  id: z.string(),
  title: z.string(),
  text: z.string(),
  url: z.string(),
  metadata: z.record(z.string(), z.string()),
});
