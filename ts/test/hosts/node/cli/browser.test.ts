import { beforeEach, expect, test, vi } from "vitest";
import {
  CHANNELS,
  captureSession,
  launch,
  NO_PLAYWRIGHT,
  START_URL,
} from "../../../../src/hosts/node/cli/browser.ts";

const mocked = vi.hoisted(() => ({
  missing: false,
  launches: [] as unknown[],
  log: [] as string[],
}));

function fakeBrowser(signedIn: boolean) {
  const page = {
    goto: async (url: string) => mocked.log.push(`goto ${url}`),
    url: () => "https://lms.uzh.ch/auth/MyCoursesSite/0",
    evaluate: async () => signedIn,
  };
  const context = {
    newPage: async () => page,
    pages: () => [page],
    cookies: async (url: string) => {
      mocked.log.push(`cookies ${url}`);
      return [
        { name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" },
        { name: "edu", value: "x", domain: ".eduid.ch", path: "/" },
      ];
    },
  };
  return { newContext: async () => context, close: async () => mocked.log.push("close") };
}

vi.mock("playwright-core", () => ({
  get chromium() {
    if (mocked.missing) {
      throw new Error("Cannot find package 'playwright-core'");
    }
    return {
      launch: async (options: unknown) => {
        mocked.launches.push(options);
        return fakeBrowser(true);
      },
    };
  },
}));

beforeEach(() => {
  mocked.missing = false;
  mocked.launches = [];
  mocked.log = [];
});

test("captures only the lms.uzh.ch cookies and closes the browser", async () => {
  const state = await captureSession(5);
  expect(state.cookies).toEqual([
    { name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" },
  ]);
  expect(mocked.launches).toEqual([{ channel: "msedge", headless: false }]);
  expect(mocked.log).toEqual([`goto ${START_URL}`, "cookies https://lms.uzh.ch", "close"]);
});

test("closes the browser when sign-in fails", async () => {
  const chromium = { launch: async () => fakeBrowser(false) } as never;
  await expect(captureSession(0.001, async () => chromium)).rejects.toThrow("not signed in");
  expect(mocked.log.at(-1)).toBe("close");
});

test("explains how to install playwright-core when it is missing", async () => {
  mocked.missing = true;
  await expect(captureSession(5)).rejects.toThrow(NO_PLAYWRIGHT);
});

test("launch falls back through the channels and lists every failure", async () => {
  const tried: unknown[] = [];
  const chromium = {
    launch: async (options: { channel?: string }) => {
      tried.push(options.channel);
      throw new Error(`no ${options.channel ?? "chromium"}\ndetails`);
    },
  } as never;
  await expect(launch(chromium)).rejects.toThrow(
    "no browser found. Install Chrome or Edge, or run `npx playwright-core install chromium`.\n" +
      "msedge: Error: no msedge\nchrome: Error: no chrome\nchromium: Error: no chromium",
  );
  expect(tried).toEqual([...CHANNELS]);
});
