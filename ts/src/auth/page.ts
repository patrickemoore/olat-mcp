/** The consent page: plain HTML with inline CSS, so it needs no assets and no script. */

const STYLE =
  "body{font:16px system-ui,sans-serif;max-width:26rem;margin:4rem auto;padding:0 1rem}" +
  "input,button{font:inherit;width:100%;padding:.6rem;margin:.4rem 0;box-sizing:border-box}" +
  "button{cursor:pointer}.err{color:#b00020}.host{font-weight:bold}";
const CODE = `<label for="code">Owner code</label>
<input id="code" type="password" name="owner_code" autocomplete="current-password" required>
`;
const KNOWN = "<p>This browser is remembered as yours, so no owner code is needed.</p>\n";

export interface ConsentFields {
  client: string;
  redirectUri: string;
  request: string;
  error?: string;
  status?: number;
  owner?: boolean;
}

/** Escape text for HTML content and attribute values. */
export function escapeHtml(text: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  return text.replace(/[&<>"']/g, (c) => map[c] ?? "&#x27;");
}

/**
 * Ask for the owner code, naming the client and where the browser goes next.
 *
 * The MCP spec requires showing the redirect host, so a lookalike client can't silently
 * send the code somewhere else.
 */
export function consentPage(fields: ConsentFields): Response {
  const target = splitUrl(fields.redirectUri);
  const error = fields.error ? `<p class="err" role="alert">${escapeHtml(fields.error)}</p>\n` : "";
  const body = `<p><strong>${escapeHtml(fields.client)}</strong> wants to use your OLAT through this server.</p>
<p>After you connect, you will be sent to <span class="host">${escapeHtml(target.host || fields.redirectUri)}</span>.</p>
${error}<form method="post" action="consent">
<input type="hidden" name="request" value="${escapeHtml(fields.request)}">
${fields.owner ? KNOWN : CODE}<button type="submit">Connect</button></form>`;
  return html(body, fields.status ?? 200, origin(target.scheme, target.netloc));
}

/** A page with only a message, for requests that can't be continued. */
export function errorPage(message: string, status = 400): Response {
  return html(`<p class="err">${escapeHtml(message)}</p>`, status, "");
}

/** The origin the consent form may post to and be redirected to, if it is CSP-safe. */
export function origin(scheme: string, netloc: string): string {
  // The 302 after a form post is subject to form-action, so the redirect target is allowed.
  if (scheme === "http" || scheme === "https") {
    return cspSafe(netloc) ? `${scheme}://${netloc}` : "";
  }
  return cspSafe(scheme) ? `${scheme}:` : "";
}

function cspSafe(text: string): boolean {
  return /^[\p{L}\p{N}.\-:[\]+]+$/u.test(text);
}

function splitUrl(url: string): { scheme: string; netloc: string; host: string } {
  const match = /^([A-Za-z][A-Za-z0-9+.-]*):(?:\/\/([^/?#]*))?/.exec(url);
  const netloc = match?.[2] ?? "";
  const host = netloc.replace(/^.*@/, "").replace(/:\d*$/, "").toLowerCase();
  return { scheme: (match?.[1] ?? "").toLowerCase(), netloc, host };
}

function html(body: string, status: number, formTarget: string): Response {
  const page =
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<title>Connect to your olat-mcp</title><style>${STYLE}</style></head>` +
    `<body><h1>Connect to your olat-mcp</h1>\n${body}</body></html>`;
  const csp =
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; " +
    `form-action 'self' ${formTarget}`;
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": csp.trimEnd(),
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
  };
  return new Response(page, { status, headers });
}
