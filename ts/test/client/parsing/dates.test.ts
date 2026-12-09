import { expect, test } from "vitest";
import { parseDate, zurichIso, zurichOffset } from "../../../src/client/parsing/dates.ts";

test.each([
  ["Ends at Wednesday, 12/9/2026, 12:00 PM", "2026-12-09T12:00:00+01:00"],
  ["12/9/2026, 12:30 AM", "2026-12-09T00:30:00+01:00"],
  ["Closed | 11/13/2026, 11:59 PM", "2026-11-13T23:59:00+01:00"],
  ["7/1/2026, 9:05 AM", "2026-07-01T09:05:00+02:00"],
  ["Endet am 09.12.2026 14:00", "2026-12-09T14:00:00+01:00"],
  ["1.6.2026, 08:00", "2026-06-01T08:00:00+02:00"],
  ["12/9/2026 17:15", "2026-12-09T17:15:00+01:00"],
])("parses %s", (value, expected) => {
  const parsed = parseDate(value);
  expect(parsed?.getTime()).toBe(Date.parse(expected));
  expect(parsed && zurichIso(parsed)).toBe(expected);
});

test.each([
  ["3/29/2026, 1:59 AM", 1], // summer time starts at 2:00 on 29 March 2026
  ["3/29/2026, 3:00 AM", 2],
  ["10/25/2026, 2:59 AM", 2], // and ends at 3:00 on 25 October 2026
  ["10/25/2026, 3:00 AM", 1],
])("summer time edge %s", (value, offset) => {
  const parsed = parseDate(value);
  expect(parsed && zurichOffset(parsed)).toBe(offset);
  expect(parsed && zurichIso(parsed)).toContain(`+0${offset}:00`);
});

test.each(["1 day", "13/45/2026, 1:00 PM", "31.02.2026 10:00", "1/1/2026, 25:00"])(
  "no date in %s",
  (value) => {
    expect(parseDate(value)).toBeNull();
  },
);
