/** Waiting in the browser until OLAT shows a signed-in page. */
import { SignInError } from "../../../client/auth/verify.ts";
import { BASE_URL } from "../../../client/safety.ts";

/** OLAT marks pages outside the signed-in area ("demilitarised zone") with this body class. */
export const SIGNED_IN_JS = "!!document.body && !document.body.classList.contains('o_dmz')";

/** The parts of a Playwright page and context used here. */
export interface PageLike {
  url(): string;
  evaluate(expression: string): Promise<unknown>;
}
export interface ContextLike {
  pages(): PageLike[];
}

/** Whether ``url`` is a page inside OLAT's signed-in area. */
export function isOlatPage(url: string): boolean {
  return url.startsWith(`${BASE_URL}/auth/`);
}

/**
 * Return once any tab in ``context`` shows a signed-in OLAT page.
 *
 * Throws :class:`SignInError` when every tab was closed or ``timeoutMs`` passed first.
 */
export async function waitUntilSignedIn(
  context: ContextLike,
  timeoutMs: number,
  pollMs = 1000,
  clock: () => number = Date.now,
): Promise<void> {
  const deadline = clock() + timeoutMs;
  while (context.pages().length > 0) {
    if (await anySignedIn(context.pages())) {
      return;
    }
    if (clock() >= deadline) {
      throw new SignInError(`not signed in after ${Math.round(timeoutMs / 1000)} seconds`);
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  throw new SignInError("the browser window was closed before sign-in finished");
}

async function anySignedIn(pages: PageLike[]): Promise<boolean> {
  for (const page of pages) {
    if (isOlatPage(page.url()) && (await signedIn(page))) {
      return true;
    }
  }
  return false;
}

async function signedIn(page: PageLike): Promise<boolean> {
  // The page may be navigating, or already closed; just look again on the next poll.
  try {
    return (await page.evaluate(SIGNED_IN_JS)) === true;
  } catch {
    return false;
  }
}
