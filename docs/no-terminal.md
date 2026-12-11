# Setup without a terminal

The default setup asks a student for nothing but clicks: a browser extension, Cloudflare's
deploy button, one pasted address and Claude's connector dialog. Three pieces make it work,
and none of them is a server I run.

- **The Worker** (`ts/`), which every student deploys into their own Cloudflare account on
  the free plan. `ts/wrangler.jsonc` declares the KV namespace `OLAT_MCP_KV` and a cron
  trigger that keeps the OLAT session alive every 10 minutes.
- **The setup page** (`web/setup/`, static files on GitHub Pages at
  [patrickemoore.github.io/olat-mcp](https://patrickemoore.github.io/olat-mcp/)). It talks
  only to the student's own Worker.
- **The browser extension** (`web/extension/`, Chrome and Edge, Manifest V3). It hands the
  Worker the student's OLAT session whenever they sign in to lms.uzh.ch.

## The steps

1. **Install the extension.** The page detects it by sending it a `hello` message.
2. **Deploy.** The **Deploy to Cloudflare** button links to
   `https://deploy.workers.cloudflare.com/?url=https://github.com/patrickemoore/olat-mcp/tree/main/ts`.
   Cloudflare copies the `ts/` folder into a new repository in the student's GitHub account,
   creates the KV namespace, builds and deploys the Worker, and shows its address,
   `https://olat-mcp.<subdomain>.workers.dev`. A free Cloudflare account needs no card.
3. **Paste the address.** The page accepts any `https://` origin, with or without `/mcp`, and
   calls `POST /claim`. A fresh Worker has no owner code, so it generates one, keeps only its
   SHA-256 hash in KV and returns it once (201); every later claim gets 409. The page shows
   the code, keeps it in this tab's `sessionStorage` (so a reload after installing the
   extension keeps it) and hands the address and code to the extension. If the Worker was
   already claimed, the page asks for the saved code and checks it with `POST /pair`.
4. **Add to Claude.** The button asks the Worker for a two-minute ticket (`POST /pair` with
   the owner code) and opens `/remember?ticket=...`. That marks the browser as the owner's
   with a sealed cookie and forwards to Claude's "Add custom connector" dialog, filled in
   with the Worker's `/mcp` address, so the consent page only asks for a click on Connect.
   The pre-filled dialog link (`claude.ai/customize/connectors?modal=add-custom-connector&connectorUrl=...`)
   is not in Claude's public documentation and could change, so the page also shows the
   address with the manual steps (Customize, Connectors, Add custom connector). ChatGPT
   takes the same address with OAuth (Plugins, +, Add custom MCP server) and its sign-in
   asks for the owner code on the Worker's consent page.

## How the extension connects

The setup page hands the extension the Worker's origin and owner code through a window
message to the extension's content script (`bridge.js`), which runs on the setup page only
and relays it to the service worker. Unlike `externally_connectable`, this also works in
Firefox (desktop and Android) and in Orion on iOS, which runs Firefox add-ons. The extension
accepts only a plain `https://` origin. The extension then:

- reads the cookies of `lms.uzh.ch`, and only those (its only host permission), and posts
  them to the Worker's `POST /session` with the owner code as a bearer token;
- does so again whenever OLAT's session cookie changes or an OLAT page loads with a session
  the Worker has not had yet. OLAT allows one sign-in per person, so each new sign-in ends
  the Worker's session; this hands it the new one straight away;
- on Firefox for Android, which has no toolbar badge, skips the badge;
- on a click on its button, connects, or opens lms.uzh.ch or the setup page if needed.

The Worker's address is the student's choice, so the manifest cannot name it. The extension
needs no permission for it: `/session`, `/pair` and `/claim` answer CORS for any origin and
authenticate only with the owner code in a header, never with cookies, so a plain
cross-origin `fetch` from the service worker works. Optional host permissions would add a
browser prompt for every student and protect nothing more.

The Worker checks every pushed session with OLAT before saving it (422 otherwise), so a
signed-out cookie never replaces a working one. The extension never sees the edu-ID password
or edu-ID cookies. The session it sends is the one in the student's own browser, so clicking
"Log out" in OLAT also ends the Worker's session; closing the tab does not.

## Clicks

Counted from nothing to "Claude can read OLAT", for a student already signed in to GitHub.
edu-ID typing is the same in every setup.

| Step | Actions |
| --- | --- |
| Extension | Add to Chrome, confirm, reload the page (3) |
| Deploy | Deploy to Cloudflare, sign up or in, connect GitHub, Create and deploy (about 4) |
| Connect | Paste the address, Connect (2) |
| Claude | Add to Claude, Add, Connect (3) |
| After OLAT logs you out | Sign in to lms.uzh.ch (0 extra) |

The terminal setup on Google Cloud (`uvx olat-mcp setup`) needs Cloud Shell, a card for
billing and a command on the student's own computer: 12 or more actions and two terminals.

## What was dropped

An earlier version of the page deployed to the student's Google Cloud project after a Google
sign-in with the `cloud-platform` scope. Students objected to granting a stranger's app
access to their Google Cloud billing, and the app would have needed Google's OAuth
verification. The Cloudflare button needs no grant to any app of mine.

## Tests

`web/` has its own checks in CI: Biome (lint and format, functions of at most 20 lines),
TypeScript in `checkJs` strict mode, and `node --test` with 90% line, branch and function
coverage. `tests/web/` then drives both pieces in a real headless Chromium with Playwright
against a fake Worker (`tests/web/fake_worker.py`): claiming a fresh Worker, a refused
address, a Worker claimed before, the Add to Claude hand-off, a reload, and the extension
loaded unpacked, paired by the page, posting only the lms.uzh.ch cookie and reconnecting by
itself after an OLAT sign-in. The first test also checks that the page sends nothing to any
host but itself and the Worker.

## Phones

A page cannot read OLAT's session cookie (it is `HttpOnly`), so a bookmarklet or an iOS
Shortcut cannot hand it over; only an extension can. Chrome on Android and iOS and Safari
without an App Store app have no extensions. Signing in to OLAT in one of those ends the
server's session until the next sign-in in a browser with the extension. The same extension
runs in Firefox for Android and in Orion on iOS, so signing in to OLAT there hands the
session over like on a computer.
