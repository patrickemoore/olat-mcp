/** Deadlines, grades and the session status as the tools return them. */
import { z } from "zod";

/** A dated step of a task or test, such as the submission deadline. */
export const Deadline = z.object({
  course: z.string(),
  item: z.string(),
  step: z.string(),
  status: z.string(),
  due: z.string().nullable(),
  due_text: z.string(),
  note: z.string(),
  url: z.string(),
});

/** The performance summary of a task, test or assessment node. */
export const Grade = z.object({
  course: z.string(),
  item: z.string(),
  status: z.string(),
  fields: z.record(z.string(), z.string()),
  comment: z.string(),
  url: z.string(),
});

/** Whether the stored OLAT session still works. */
export const SessionStatus = z.object({
  signed_in: z.boolean(),
  signed_in_at: z.string().nullable(),
  message: z.string(),
});
