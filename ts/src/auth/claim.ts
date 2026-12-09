/** POST /claim: hands out the owner code of a fresh instance, once. See owner-code.ts. */
import type { AuthContext } from "./context.ts";
import { allow } from "./cors.ts";
import { json } from "./http.ts";

export const CLAIMED = "This instance already has an owner code.";

/** 201 with ``{owner_code, mcp_url}`` for the first caller, 409 for everyone after. */
export async function claim(_request: Request, ctx: AuthContext): Promise<Response> {
  const code = await ctx.owner.claim();
  if (code === null) {
    return allow(json({ error: CLAIMED }, 409));
  }
  return allow(json({ owner_code: code, mcp_url: `${ctx.baseUrl}/mcp` }, 201));
}
