/** What the changes tool returns. */
import { z } from "zod";

/** Something new or updated in a course. */
export const Change = z.object({
  kind: z.string(),
  title: z.string(),
  where: z.string(),
  changed: z.string(),
  url: z.string(),
});

/** Changes since a time, newest first, and since when files and pages are tracked. */
export const Changes = z.object({ tracking_since: z.string(), changes: z.array(Change) });
