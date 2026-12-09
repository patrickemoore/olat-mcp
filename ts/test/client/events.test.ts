import { expect, test } from "vitest";
import { jsArgs, parseEvent } from "../../src/client/events.ts";

test("parses a form event", () => {
  const event = parseEvent(
    "o_ffXHREvent('ofo_1','ofo_1_dispatchuri','o_fi2','ofo_1_eventval','2'," +
      "true,true,false,true,'download','4'); return false;",
  );
  expect(event).toEqual({
    kind: "form",
    formId: "ofo_1",
    dispatchUri: "o_fi2",
    dispatchEvent: "2",
    params: { download: "4" },
  });
});

test("parses a component event with escapes and a trailing comma", () => {
  const event = parseEvent(
    "this.classList.add('x');o_XHREvent(\"/auth/9:1/\",true,true,'cid','it\\'s','taid','2',);",
  );
  expect(event).toEqual({
    kind: "component",
    url: "/auth/9:1/",
    params: { cid: "it's", taid: "2" },
  });
});

test.each([null, undefined, "", "alert(1)", "o_ffXHREvent('a','b')", "o_XHREvent()"])(
  "ignores %s",
  (source) => {
    expect(parseEvent(source)).toBeNull();
  },
);

test("jsArgs without the function", () => {
  expect(jsArgs("foo()", "bar")).toBeNull();
});
