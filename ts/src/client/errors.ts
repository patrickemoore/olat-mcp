/** Errors raised by the OLAT client. */

/** Something went wrong talking to OLAT. */
export class OlatError extends Error {
  override name = "OlatError";
}

/** The OLAT session is missing or has expired; the user has to sign in again. */
export class SessionExpiredError extends OlatError {
  override name = "SessionExpiredError";
}

/** A request was blocked because it could change something in OLAT. */
export class ReadOnlyViolationError extends OlatError {
  override name = "ReadOnlyViolationError";
}

/** The course, node, folder or file does not exist or is not visible to the user. */
export class NotFoundError extends OlatError {
  override name = "NotFoundError";
}

/** An argument the caller passed is not valid, such as a node id that is not a number. */
export class ValueError extends Error {
  override name = "ValueError";
}

/** ``value`` in quotes, the way the Python client shows names in its messages. */
export function quoted(value: string): string {
  const quote = value.includes("'") && !value.includes('"') ? '"' : "'";
  const escaped = value
    .replaceAll("\\", "\\\\")
    .replaceAll(quote, `\\${quote}`)
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\r")
    .replaceAll("\t", "\\t");
  return `${quote}${escaped}${quote}`;
}
