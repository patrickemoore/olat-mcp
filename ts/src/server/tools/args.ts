/** Arguments several tools share, with the descriptions the model sees. */
import { z } from "zod";
import { ToolError } from "../errors.ts";

export const course = z.string().describe("Course key, or words from the course title.");
export const anyCourse = z
  .string()
  .nullable()
  .default(null)
  .describe("Course key or words from its title. All active courses if empty.");
export const forumNode = z.string().describe("Id of a forum node from course_tree.");
export const folderNode = z.string().describe("Id of a folder node from course_tree.");

/** An optional ISO 8601 time; ``describe`` says what it is for. */
export const time = (describe: string) => z.string().nullable().default(null).describe(describe);

const ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;

/** ``value`` as a time; a time without an offset is UTC, as in the Python server. */
export function parseTime(value: string | null): Date | null {
  if (value === null || value === "") {
    return null;
  }
  const text = value.trim();
  const match = ISO.exec(text);
  const zoned = match?.[1] === undefined || match[4] !== undefined;
  const date = new Date(zoned ? text : `${text}Z`);
  if (match === null || Number.isNaN(date.getTime())) {
    throw new ToolError(`not an ISO 8601 time: ${value}`);
  }
  return date;
}

/** ``date`` in ISO 8601 with seconds, in UTC, like Python's ``isoformat(timespec="seconds")``. */
export function utcIso(date: Date): string {
  return `${date.toISOString().slice(0, 19)}+00:00`;
}
