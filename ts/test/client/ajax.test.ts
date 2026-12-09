import { expect, test } from "vitest";
import { eventRequest } from "../../src/client/ajax.ts";
import { OlatError, ReadOnlyViolationError } from "../../src/client/errors.ts";
import type { ComponentEvent, FormEvent } from "../../src/client/events.ts";

const FORM = '<form id="ofo_1" action="ACTION"><input name="_csrf" value="t"></form>';
const DOWNLOAD: FormEvent = {
  kind: "form",
  formId: "ofo_1",
  dispatchUri: "u",
  dispatchEvent: "2",
  params: { download: "1" },
};
const component = (url: string, params: Record<string, string>): ComponentEvent => ({
  kind: "component",
  url,
  params,
});

test("component events send their own csrf token", () => {
  const own = component("/auth/1:2/", { cid: "run.download", _csrf: "own" });
  expect(eventRequest("'_csrf','page'", own)).toEqual({
    action: "/auth/1:2/",
    data: { cid: "run.download", _csrf: "own" },
  });
  const bare = component("/auth/1:2/", { cid: "run.download" });
  expect(eventRequest("'_csrf','page'", bare).data._csrf).toBe("page");
  expect(eventRequest("", bare).data._csrf).toBe("");
});

test("form event request", () => {
  expect(eventRequest(FORM.replace("ACTION", "/auth/x/"), DOWNLOAD)).toEqual({
    action: "/auth/x/",
    data: { _csrf: "t", dispatchuri: "u", dispatchevent: "2", download: "1" },
  });
  const bare = eventRequest("<form id='ofo_1' action='/auth/y/'></form>", DOWNLOAD);
  expect(bare.data._csrf).toBe("");
});

test("event request refusals", () => {
  const remove = { ...DOWNLOAD, params: { delete: "1" } };
  expect(() => eventRequest(FORM, remove)).toThrow(ReadOnlyViolationError);
  expect(() => eventRequest(FORM, { ...DOWNLOAD, formId: "ofo_9" })).toThrow(OlatError);
  expect(() => eventRequest(FORM, { ...DOWNLOAD, formId: "ofo_9" })).toThrow(/not found/);
  const evil = FORM.replace("ACTION", "https://evil.example/");
  expect(() => eventRequest(evil, DOWNLOAD)).toThrow(ReadOnlyViolationError);
  expect(() => eventRequest("<form id='ofo_1'></form>", DOWNLOAD)).toThrow(
    "unexpected event target ''",
  );
  expect(() => eventRequest("", component("/dmz/x", { taid: "1" }))).toThrow(
    ReadOnlyViolationError,
  );
});
