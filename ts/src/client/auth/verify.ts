/** Check that a session captured in the browser also works from plain HTTP. */

import { OlatClient } from "../client.ts";
import { OlatError } from "../errors.ts";
import type { SessionSource, SessionState } from "../session.ts";
import type { ClientOptions } from "../transport.ts";

/** The sign-in did not produce a usable OLAT session. */
export class SignInError extends Error {
  override name = "SignInError";
}

/** Check the session works without a browser; return it with refreshed cookies. */
export async function verify(
  state: SessionState,
  options: ClientOptions = {},
): Promise<SessionState> {
  if (!state.cookies.length) {
    throw new SignInError("OLAT set no cookies; nothing to save");
  }
  let kept = state;
  const source: SessionSource = {
    load: async () => kept,
    save: async (fresh) => {
      kept = fresh;
    },
  };
  const ok = await keepAlive(source, options);
  if (!ok) {
    throw new SignInError("OLAT signed the session out as soon as it left the browser");
  }
  return kept;
}

async function keepAlive(source: SessionSource, options: ClientOptions): Promise<boolean> {
  const client = await OlatClient.open(source, options);
  try {
    return await client.keepAlive();
  } catch (error) {
    if (error instanceof OlatError) {
      throw new SignInError(`OLAT rejected the session outside the browser: ${error.message}`);
    }
    throw error;
  } finally {
    await client.close();
  }
}
