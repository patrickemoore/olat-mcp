import { describe, expect, test } from "vitest";
import { ReadOnlyViolationError } from "../../src/client/errors.ts";
import type { ComponentEvent, FormEvent, UiEvent } from "../../src/client/events.ts";
import { assertReadOnly } from "../../src/client/read-only.ts";

const form = (params: Record<string, string>): FormEvent => ({
  kind: "form",
  formId: "f",
  dispatchUri: "u",
  dispatchEvent: "2",
  params,
});
const component = (params: Record<string, string>): ComponentEvent => ({
  kind: "component",
  url: "/auth/1/",
  params,
});

describe("the read-only allow-list allows", () => {
  test.each<UiEvent>([
    form({ download: "3", _csrf: "x" }),
    form({ select: "0" }),
    form({ tab: "Closed" }),
    component({ taid: "2" }),
    component({ cid: "run.download" }),
  ])("allows %j", (event) => {
    expect(() => assertReadOnly(event)).not.toThrow();
  });
});

describe("the read-only allow-list blocks", () => {
  test.each<UiEvent>([
    form({ delete: "3" }),
    form({ download: "3", delete: "1" }),
    form({ download: "../x" }),
    form({ tab: "Search" }),
    form({ taid: "2" }),
    form({ toString: "1" }),
    component({ cid: "logout" }),
    component({ taid: "x" }),
  ])("blocks %j", (event) => {
    expect(() => assertReadOnly(event)).toThrow(ReadOnlyViolationError);
  });

  test("names the parameters it refused", () => {
    expect(() => assertReadOnly(form({ download: "3", delete: "1" }))).toThrow(
      "form event ['delete', 'download'] is not on the read-only allow-list",
    );
  });
});
