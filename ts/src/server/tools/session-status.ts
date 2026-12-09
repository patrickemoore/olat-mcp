/** session_status: whether the stored OLAT session still works. */
import { SessionStatus } from "../models/assessment.ts";
import type { Runtime } from "../runtime.ts";
import { SIGN_IN_AGAIN } from "../session.ts";
import { defineTool } from "../tool.ts";

export const SIGNED_IN = "Signed in to OLAT. The server keeps the session alive by itself.";

/** The session_status tool. */
export const sessionStatus = (rt: Runtime) =>
  defineTool({
    name: "session_status",
    title: "Session Status",
    description:
      "Check whether the OLAT session still works and when the user signed in.\n\n" +
      "If it does not, tell the user to sign in to lms.uzh.ch in the browser with the olat-mcp " +
      "extension, or to run `olat-mcp login` on their computer.",
    input: {},
    output: SessionStatus,
    run: async () => {
      const { signedIn, signedInAt } = await rt.session.status();
      const message = signedIn ? SIGNED_IN : SIGN_IN_AGAIN;
      return { signed_in: signedIn, signed_in_at: signedInAt, message };
    },
  });
