import { expect, test } from "vitest";
import { parseNotification, toFloat } from "../../../src/hosts/google/notification.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
const envelope = (data: string) => bytes(JSON.stringify({ message: { data } }));
const encoded = (notice: unknown) => envelope(btoa(JSON.stringify(notice)));

test("reads cost, budget and currency", () => {
  const notice = { costAmount: 5.5, budgetAmount: 5, currencyCode: "CHF", alertThreshold: 1 };
  expect(parseNotification(encoded(notice))).toEqual({ cost: 5.5, budget: 5, currency: "CHF" });
  const strings = { costAmount: " 1_0.5 ", budgetAmount: "5", currencyCode: "USD" };
  expect(parseNotification(encoded(strings))).toEqual({ cost: 10.5, budget: 5, currency: "USD" });
});

test.each([
  "not json",
  "[]",
  "null",
  '{"message": {}}',
  '{"message": []}',
  '{"message": {"data": 1}}',
  '{"message": {"data": "%%%"}}',
  '{"message": {"data": "QQ"}}',
  '{"message": {"data": ""}}',
])("malformed envelopes are refused (%s)", (body) => {
  expect(parseNotification(bytes(body))).toBeNull();
});

test.each([
  { costAmount: 1 },
  { costAmount: 1, budgetAmount: 5 },
  { costAmount: null, budgetAmount: 5, currencyCode: "USD" },
  { costAmount: "1,5", budgetAmount: 5, currencyCode: "USD" },
  ["not", "an", "object"],
])("malformed notices are refused (%o)", (notice) => {
  expect(parseNotification(encoded(notice))).toBeNull();
});

test("notices that are not JSON or not UTF-8 are refused", () => {
  expect(parseNotification(envelope(btoa("nope")))).toBeNull();
  expect(parseNotification(envelope(btoa("\xff\xfe")))).toBeNull();
  expect(parseNotification(new Uint8Array([0xff]))).toBeNull();
});

test.each([
  [7.5, 7.5],
  [true, 1],
  [false, 0],
  ["1e3", 1000],
  ["-.5", -0.5],
  ["2.", 2],
  ["inf", Number.POSITIVE_INFINITY],
  ["-Infinity", Number.NEGATIVE_INFINITY],
])("amounts read as Python's float() reads them (%o)", (value, expected) => {
  expect(toFloat(value)).toBe(expected);
});

test("NaN reads as NaN and garbage throws", () => {
  expect(toFloat("nan")).toBeNaN();
  for (const value of ["", "1__0", "_1", "1e", "0x10", "five", null, [], {}]) {
    expect(() => toFloat(value)).toThrow(TypeError);
  }
});
