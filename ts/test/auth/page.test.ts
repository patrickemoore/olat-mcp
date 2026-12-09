import { expect, test } from "vitest";
import { consentPage, errorPage, escapeHtml, origin } from "../../src/auth/page.ts";

test("the CSP origin is only for plain hosts", () => {
  expect(origin("https", "claude.ai")).toBe("https://claude.ai");
  expect(origin("https", "user@evil;x")).toBe("");
  expect(origin("", "")).toBe("");
  expect(origin("bad scheme", "")).toBe("");
});

test("escaping covers quotes", () => {
  expect(escapeHtml(`<a href='x'>&"</a>`)).toBe(
    "&lt;a href=&#x27;x&#x27;&gt;&amp;&quot;&lt;/a&gt;",
  );
});

test("the redirect host drops user info and port", async () => {
  const page = consentPage({
    client: "c",
    redirectUri: "https://u@Host.example:8443/cb",
    request: "r",
  });
  expect(await page.text()).toContain('<span class="host">host.example</span>');
});

test("an error page carries only the message", async () => {
  const page = errorPage("<gone>", 410);
  expect(page.status).toBe(410);
  expect(await page.text()).toContain('<p class="err">&lt;gone&gt;</p>');
  expect(page.headers.get("content-security-policy")).toMatch(/form-action 'self'$/);
});
