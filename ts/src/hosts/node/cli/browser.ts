/**
 * The edu-ID sign-in in a real browser, keeping only the OLAT session.
 *
 * The browser opens lms.uzh.ch in a fresh, throw-away profile. The student signs in with
 * edu-ID there, MFA included, so the password and codes never reach this program. Once OLAT
 * shows a signed-in page, the lms.uzh.ch cookies are copied out and the browser is closed,
 * taking every edu-ID cookie with it.
 *
 * playwright-core is an optional dependency: only this command needs it, so neither the
 * Worker bundle nor the container carries it. It drives the Chrome or Edge already installed.
 */
import type { Browser, BrowserType } from "playwright-core";
import { SignInError } from "../../../client/auth/verify.ts";
import { COURSES_PATH } from "../../../client/base.ts";
import { BASE_URL } from "../../../client/safety.ts";
import { type SessionState, sessionFromBrowserCookies } from "../../../client/session.ts";
import { waitUntilSignedIn } from "./wait.ts";

export const START_URL = BASE_URL + COURSES_PATH;
/** Edge ships with Windows and Chrome is on most other machines; undefined is Chromium. */
export const CHANNELS = ["msedge", "chrome", undefined] as const;
export const NO_PLAYWRIGHT =
  "login needs playwright-core. Install it with: npm install --save-optional playwright-core";

type Chromium = Pick<BrowserType, "launch">;

/** Open a visible browser, preferring one that is already installed. */
export async function launch(chromium: Chromium): Promise<Browser> {
  const failures: string[] = [];
  for (const channel of CHANNELS) {
    try {
      return await chromium.launch(
        channel === undefined ? { headless: false } : { channel, headless: false },
      );
    } catch (error) {
      failures.push(`${channel ?? "chromium"}: ${String(error).split("\n")[0]}`);
    }
  }
  const hint =
    "no browser found. Install Chrome or Edge, or run `npx playwright-core install chromium`.";
  throw new SignInError([hint, ...failures].join("\n"));
}

/** Let the student sign in and return the OLAT session, without anything from edu-ID. */
export async function captureSession(
  waitSeconds: number,
  load: () => Promise<Chromium> = loadChromium,
): Promise<SessionState> {
  const browser = await launch(await load());
  try {
    const context = await browser.newContext(); // fresh profile, gone after close()
    await (await context.newPage()).goto(START_URL);
    await waitUntilSignedIn(context, waitSeconds * 1000);
    return sessionFromBrowserCookies(await context.cookies(BASE_URL));
  } finally {
    await browser.close();
  }
}

async function loadChromium(): Promise<Chromium> {
  try {
    return (await import("playwright-core")).chromium;
  } catch {
    throw new Error(NO_PLAYWRIGHT);
  }
}
