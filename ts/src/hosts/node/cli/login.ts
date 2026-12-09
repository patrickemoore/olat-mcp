/** ``olat-mcp login`` and ``logout``: get a fresh OLAT session into the right place. */
import type { CliDeps } from "./deps.ts";
import type { RemoteSessionStore } from "./remote.ts";
import { openTarget, withRetries } from "./target.ts";

/** Sign in in a browser, verify the session and save it; returns the exit code. */
export async function login(
  to: string | undefined,
  timeoutSeconds: number,
  deps: CliDeps,
): Promise<number> {
  // Open the target first, so the owner code is asked for before the browser opens.
  const target = await openTarget(to, deps);
  deps.stderr("A browser window opens on lms.uzh.ch. Sign in with edu-ID there.\n");
  const state = await deps.verify(await deps.capture(timeoutSeconds));
  await withRetries(target, () => target.save(state), deps);
  deps.stderr(`Signed in. OLAT session saved to ${target.where}.\n`);
  if (target.remote !== undefined) {
    await openClaude(target.remote, deps);
  }
  return 0;
}

/** Open Claude's connector dialog in a browser that the instance will know as the owner's. */
export async function openClaude(remote: RemoteSessionStore, deps: CliDeps): Promise<void> {
  let link: string;
  try {
    link = await remote.pair();
  } catch {
    return; // an older instance without /pair: the setup's "Add to Claude" link still works
  }
  if (await deps.openUrl(link)) {
    deps.stderr("Your browser now opens Claude: click Add, then Connect.\n");
  } else {
    deps.stderr(`To connect Claude, open this link within 2 minutes:\n  ${link}\n`);
  }
}

/** Delete the stored session; returns the exit code. */
export async function logout(to: string | undefined, deps: CliDeps): Promise<number> {
  const target = await openTarget(to, deps);
  await withRetries(target, () => target.clear(), deps);
  deps.stderr(`OLAT session deleted from ${target.where}.\n`);
  return 0;
}
