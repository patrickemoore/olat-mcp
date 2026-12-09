/**
 * Lets the setup page and the browser extension call /session, /pair and /claim from a
 * browser. They authenticate with the owner code as a bearer token, never with cookies, so
 * any origin may call them: a page without the code gets 401 like any other caller.
 */

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "POST, DELETE",
  "Access-Control-Max-Age": "600",
};

/** Answer a browser's CORS preflight. */
export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/** ``response`` with the header that lets a browser page read it. */
export function allow(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(response.body, { status: response.status, headers });
}
