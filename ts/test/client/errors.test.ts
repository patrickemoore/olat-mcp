import { expect, test } from "vitest";
import { NotFoundError, OlatError, quoted, SessionExpiredError } from "../../src/client/errors.ts";

test("errors are OlatErrors with their own names", () => {
  const error = new NotFoundError("gone");
  expect(error).toBeInstanceOf(OlatError);
  expect(error.name).toBe("NotFoundError");
  expect(new SessionExpiredError("x").name).toBe("SessionExpiredError");
});

test.each([
  ["plain", "'plain'"],
  ["it's", '"it\'s"'],
  ["both ' and \"", "'both \\' and \"'"],
  ["a\\b\n\r\t", "'a\\\\b\\n\\r\\t'"],
])("quoted %s", (value, expected) => {
  expect(quoted(value)).toBe(expected);
});
