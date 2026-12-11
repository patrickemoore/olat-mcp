# Design

## Components

The Python package in `src/` is the reference implementation and serves the local and
Google Cloud setups. A TypeScript port in `ts/` runs the same tools as each student's
Cloudflare Worker, the default setup. Only the transport and the place the session is kept
differ.

![Architecture](architecture.svg)

Inside the package the layers are kept separate, so the OLAT client can be tested without
MCP and the server without OLAT:

| Package | Responsibility |
| --- | --- |
| `olat_mcp.client` | OLAT client: `httpx` session, request pacing, HTML parsing with `selectolax`, calendar and RSS feeds |
| `olat_mcp.storage` | Loads and saves the session cookie: OS keyring locally, Fernet-encrypted Firestore in the cloud |
| `olat_mcp.server` | FastMCP tools over stdio or HTTP; in the cloud, a built-in OAuth sign-in that asks for your owner code |
| `olat_mcp.cli` | `olat-mcp login`, `logout`, `serve`, `--version` |

Tests mirror this layout under `tests/`.

## Signing in

edu-ID sign-in needs JavaScript and sometimes MFA, so it happens in a real browser on your
computer. Only the resulting lms.uzh.ch session cookie is kept; the edu-ID password and
edu-ID's own cookies never leave the browser.

```mermaid
sequenceDiagram
    actor You
    participant CLI as olat-mcp login
    participant Browser as Browser (Playwright)
    participant EduID as SWITCH edu-ID
    participant OLAT as lms.uzh.ch
    participant Store as Keychain or your instance

    You->>CLI: olat-mcp login
    CLI->>Browser: open lms.uzh.ch
    Browser->>EduID: redirect to sign-in
    You->>EduID: password, MFA if asked
    EduID->>OLAT: SAML assertion
    OLAT-->>Browser: OLAT session cookie
    CLI->>Browser: read the lms.uzh.ch cookies only
    CLI->>Browser: close, discard the profile
    CLI->>OLAT: check the session works without a browser
    CLI->>Store: save it (encrypted in the cloud)
```

## Answering a request

Each tool call turns into a few plain GET requests to stable OLAT URLs, paced at most one
every half second, and the HTML is parsed into structured results.

```mermaid
sequenceDiagram
    participant Claude
    participant Server as olat-mcp
    participant Store as Session store
    participant OLAT as lms.uzh.ch

    Claude->>Server: list_folder("ATAI", "Materials")
    Server->>Store: load session cookie
    Server->>OLAT: GET /auth/RepositoryEntry/{key}/CourseNode/{node}
    OLAT-->>Server: HTML
    Server->>Server: parse table, build links
    Server-->>Claude: files with size, type, date and OLAT link
```

If the session has ended, the tool says so and asks you to sign in again, in the browser with
the extension or with `olat-mcp login`.
The calendar and subscription feeds use their own tokens, so calendar entries and most of
`whats_new` keep working in the meantime.

## Decisions

These are the decisions the code is built around, and why.

**What changed, and since when.** OLAT's subscription feed has no dates, and folders show no
dates either. Forum threads do, so `changes` uses those. For files and menu entries it keeps
the date it first saw each one, as a 16-character hash of the name, never the name itself:
in `~/.olat-mcp/seen.json` locally, or one Firestore document on Cloud Run. Anything that was
already there on the first run has no date, which the result says with `tracking_since`.

**Web session over plain HTTP, no browser.** OLAT's REST API (`/restapi/`) returns 403 to
students, on and off the UZH network, so it is not an option. The web UI works from anywhere
with a session cookie, and course nodes have stable deep links
(`/auth/RepositoryEntry/<key>/CourseNode/<id>`). The client is `httpx` plus an HTML parser
(`selectolax`), which keeps the cloud image small and cold starts fast. A browser
(Playwright) is used only for the one-time edu-ID sign-in, on your own computer.

**Only safe GETs of stable URLs, plus a short allow-list of view events.** The client
GETs deep links (`/auth/RepositoryEntry/<key>/CourseNode/<id>`, and
`.../path%3D~~Folder~~Sub/0` inside folders), mapper resources (`/m/...`) and the token
feeds, and refuses any other path. OLAT's component URLs (`/auth/1%3A2%3A...`) are never
requested with GET, because they trigger UI actions, logout among them. A few things have
no deep link, so the client posts exactly these AJAX events and rejects every other one
before it is sent: a folder row's download button, a document node's Download button, opening a forum thread, the "Finished
courses" tab, and the RSS tab on the subscriptions page. Each needs the page's CSRF token,
which the client reads from the page it just loaded.

**Its own OLAT window.** OLAT keeps UI state per browser window (the `oow` parameter). The
client picks a window id of its own, so it can share a session cookie with a browser tab
the student has open without either disturbing the other. This was tested against
lms.uzh.ch with a live session.

**Token feeds.** OLAT's personal RSS feed of subscription news (`/rss/personal/...`) and the
iCal calendar feed (`/ical/...`) work without a session, so news and calendar keep working
after the session expires. Their URLs contain a secret token and are stored like the
session.

**File text in memory.** `read_file` downloads a file into memory, pulls the text out and
drops the file. PDFs go through `pypdf` (pure Python, no system libraries); `.pptx` and
`.docx` and `.xlsx` are zip files whose text runs and cells are read directly, so there is no Office library and no
XML parser for a hostile file to attack. Jupyter notebooks come back as Markdown and code
cells without outputs. A survey of one student's 130 course files (December 2026) found
about half PDFs and a fifth notebooks, which set the formats. Long files come back in parts of
about 5,000 tokens, and the text of the last few files stays in memory for 10 minutes so
reading part 2 doesn't download again. Files shown on their own in the course menu (document nodes) are read through their Download
button; OLAT names them only in the download's `Content-Disposition` header. Scanned PDFs and
old `.ppt`/`.doc` files are not read.

**Read-only.** Version 1 has no tools that change anything on OLAT. If write tools (forum
posts, uploads) are ever added they will be opt-in and confirmed per action. Reading is not
perfectly invisible to OLAT, though: opening a course node can count as a visit in
learning-path courses, and opening a forum thread marks it as read, exactly as in the
browser.

**Your instance, your session.** Each student runs their own copy: as a Vercel project in their
own account, locally over stdio, or as their own Cloud Run service. Nobody operates a
shared service, so no one else ever holds your OLAT session. UZH's rules and the edu-ID terms
forbid handing your login to someone else, and an operator-run service would mean exactly
that.

**Default hosting: the student's own Vercel project.** The default had to be free, need no
card and no terminal, run with the student's laptop off, and keep me out of the data path.
The student clicks "Deploy to Vercel", which copies `ts/` into their own GitHub account and
deploys it on Vercel's Hobby plan with a free Upstash Redis database for the encrypted
session, keys and OAuth registrations; the static setup page on GitHub Pages is all I host.
The deployment is two functions in Frankfurt (`fra1`, nearest to lms.uzh.ch): one serves
every route, the other is private and runs from a Vercel schedule every 15 minutes (Hobby's
shortest, with up to 15 minutes of jitter) to keep the OLAT session from idling out, which
takes a couple of hours. Hobby asks for no card and cannot bill: past a limit, things stop
until the month resets. Status: built and smoke-tested in CI (`ts/scripts/vercel-smoke.ts`);
the first live deploy is pending.

*Why not the Cloudflare Worker that was the default first.* It was built and passed a live
test end to end (deploy button, claim, extension, ChatGPT reading a 58-page PDF), but the
Workers Free plan allows 10 ms of CPU per request. Our requests measured 45 to 140 ms for a
plain tool call, 300 to 700 ms for two PDF pages and about 800 ms for a search. Cloudflare
tolerates "infrequent" overruns only: a test Worker that kept overrunning was cut off on
every request near 10 ms. Cloudflare's built-in HTMLRewriter was no faster than the parser
we use (8 to 9 ms per OLAT page), and PDF text extraction alone is 15 to 110 ms. So the Worker
stays in the repository (`ts/src/hosts/worker.ts`) for students who take Workers Paid at
USD 5 a month, but it is not the default.

Other hosts considered and rejected:

- *A router I run in front of students' own backends.* Whoever terminates TLS sees the
  plaintext, so the router would see every session cookie and course page.
- *A redirect from my domain to the student's server.* MCP clients drop the `Authorization`
  header when they follow a redirect to another host, so the OAuth token never arrives.
- *A trusted execution environment run by me*, so that even I could not read the sessions.
  Confidential VMs cost about USD 16 to 44 a month, for one service that still holds every
  student's session.
- *Google Apps Script in the student's own Google account*: free and no card, but its web
  apps answer with a 302 to a different host, and following that redirect turns Claude's POST
  into a GET, so MCP requests never arrive.
- *Deno Deploy, Val Town*: both are shutting down the free hosting this would need.
- *Hugging Face Spaces*: private Spaces and the persistent storage a session needs require PRO.
- *Netlify Free*: also no card, but a hard cap of 300 credits a month shared by functions,
  requests and bandwidth, and no keep-alive schedule we could confirm on the free plan.
- *Vercel Blob instead of Redis*: Hobby includes 10,000 reads and 2,000 writes a month, and
  each request reads the session and keys, so a month of keep-alives alone would use most of
  it. Upstash's free database allows 500,000 commands a month.
- *Google Cloud from a setup page* (Google sign-in with the `cloud-platform` scope): it
  worked, but students objected to granting a stranger's app access to their billing, and
  the app would have needed Google's OAuth verification. Cloud Run stays available through
  the terminal command for those who want it.

**Cloud Run, scaled to zero (advanced setup).** A server that runs only while it answers a request fits a
tool used a few times a day. With a maximum of one instance, a bug can't scale into a bill.
Everything is deployed with OpenTofu from `infra/`, so the setup is reviewable and can be
removed with one command. If lms.uzh.ch ever refuses Google Cloud's IP addresses, the same
container runs on a small VPS (about EUR 6 a month) instead.

**Stateless server, state in managed stores.** Cloud Run keeps nothing between cold starts,
so the session cookie, the OAuth client registrations and the keys live in Firestore and
Secret Manager; issued tokens are encrypted and self-contained, so nothing else is stored. Claude stays connected across cold starts.

**Keep-alive instead of re-login.** OLAT ends idle sessions after a couple of hours. On a
Worker, a cron trigger touches the session every 10 minutes. On Cloud Run, a Cloud
Monitoring uptime check sends one light authenticated request every 15 minutes from three
regions, so a session lasts as long as OLAT allows. The service is public at the network
level, so the `/keepalive` route checks the Google-signed OIDC token of the project's
Monitoring service agent (signature and account; its audience is a run.app URL the service
cannot know) itself, and answers 503 once the OLAT session is gone. There is deliberately no
automatic
re-login on the server, since that would mean storing edu-ID credentials. Cloud Scheduler
was the first choice, but in a Google Workspace organization its API refused every call,
even from a project Owner whose IAM check passed, so the keep-alive moved to an uptime
check, which is free at this volume.

**One OLAT sign-in at a time.** OpenOLAT keeps one web session per person: a new sign-in
anywhere ends the previous one ([`UserSessionManager.signOn`](https://github.com/OpenOLAT/OpenOLAT/blob/master/src/main/java/org/olat/core/util/session/UserSessionManager.java)).
Only REST and WebDAV sessions are exempt, and lms.uzh.ch answers 403 to every REST call. So
the session the instance holds lives until you sign in to OLAT somewhere else, not until a
timer runs out: on 9 Dec 2026 the keep-alive held one for 8.5 hours, and it ended within
minutes of a sign-in in another browser. The fix is to share instead of compete. The browser extension
sends OLAT's session to the instance whenever the session cookie changes, so the browser and
the instance use the same session (OLAT keeps UI state per window id, so they do not disturb
each other) and a sign-in in that browser reconnects the instance at once. A sign-in on a
phone still ends it until the next sign-in in that browser.

**An owner code instead of a third-party sign-in.** Claude's custom connectors need OAuth.
Instead of asking every student to register an OAuth app with GitHub or Google, the instance
is its own small OAuth server (dynamic client registration, PKCE). Its sign-in page asks for
an owner code: on Cloud Run 32 random characters generated at deploy time and kept in Secret
Manager; on a Worker generated by the first `POST /claim`, which the setup page makes right
after the deploy, with only its hash kept in KV.
Codes and tokens are Fernet-encrypted with keys derived from the session key, every
authorization asks for the code again, and ten wrong codes lock the page for 15 minutes.
This removed the slowest manual step of the setup and the need for a GitHub account.

**One command to deploy.** `olat-mcp setup` (one command in Cloud Shell) does what used
to be a page of instructions: create the project, link billing, enable APIs, create a state
bucket, fetch a checksum-verified OpenTofu if none is installed, and apply `infra/` with a
short-lived gcloud access token, so no application-default login is needed. It is
idempotent, so it can be re-run at any time. Counted on the setup steps: from about
20 shell commands, four tools to install, a GitHub OAuth app form and a hand-edited tfvars
file (about 20 to 30 minutes), down to one command in Cloud Shell, one command that setup
prints for your computer, an edu-ID sign-in, and two clicks in Claude. The owner code rides
inside that command, so it is never typed (first live run, 9 December: 17 minutes including
waiting for billing; the redeploy takes about 30 seconds).

**Remembering the owner's browser.** After `login --to` has saved the session, it asks the
instance (with the owner code) for a two-minute ticket and opens `/remember?ticket=...` in
the default browser; the setup page's Add to Claude button does the same in a new tab. That sets a sealed, HttpOnly, SameSite=Lax cookie valid for 90 days and
forwards to Claude's "Add custom connector" dialog, so the consent page shows only a Connect
button. Lax keeps other sites from posting the consent form with the cookie, and the page
still names the client and its redirect host. Any other browser is asked for the code.

**Sign-in in your own browser, and only the OLAT session leaves it.** `olat-mcp login`
opens Edge or Chrome (Playwright, falling back to its own Chromium) on lms.uzh.ch in a
fresh, throw-away profile. You sign in with edu-ID there, MFA included; the program never
sees your password or codes. Once OLAT shows a signed-in page, it copies out only the
cookies for `lms.uzh.ch`, closes the browser, and with it discards every edu-ID cookie. It
then checks that the session works from plain HTTP before storing it. Locally it goes to
the keychain. With `--to` it is sent once over HTTPS to your own instance, authorised by the
owner code, which encrypts it into Firestore; so your computer needs no Google credentials.
Playwright and the Google libraries are optional extras (`login`, `cloud`), so the server
image does not carry a browser driver.

In the default setup the browser extension does the same from the student's everyday
browser: once they are signed in to lms.uzh.ch, it posts only that site's cookies to their
Worker's `/session` with the owner code (see [setup without a terminal](no-terminal.md)).

**WebDAV when available.** On the UZH network or VPN, OLAT's WebDAV endpoint is faster for
folder listings and downloads if you have set a WebDAV password. The local server detects it
automatically and never asks you to connect to the VPN. The cloud version doesn't use it.

**Polite to the server.** One request at a time, at least half a second apart, and only for
what you ask for; no crawling. Course material is never shared between users, since some
courses forbid redistribution.

**Published as packages, not as a service.** A version tag publishes the package to PyPI
(trusted publishing, no stored token) and lists it in the official
[MCP Registry](https://registry.modelcontextprotocol.io) as
`io.github.patrickemoore/olat-mcp`, for local use with `uvx olat-mcp serve`. Both jobs wait
for every CI check, including the end-to-end tests. The container image on GitHub Container
Registry is what your own Cloud Run deployment pulls; it is not listed in the registry,
because it needs your Google Cloud project to run. There is no shared server URL to list.
This tool is not in Anthropic's Claude connector directory, and can't be: the Software
Directory Policy (3.F) requires listed servers to call only endpoints their author owns or
controls, and this one calls OLAT, which belongs to UZH. ChatGPT likewise does not list
unofficial third-party connectors. Students add their own Worker as a custom connector, by
link.

## Roadmap

1. OLAT client: courses, course tree, node text, folders, downloads, forums, feeds,
   keep-alive. Done.
2. Sign-in: `olat-mcp login` and `logout`, locally or to your own instance. Done.
3. Cloud deployment: Cloud Run, Firestore, Secret Manager, an uptime check and a hard budget cap in
   OpenTofu. Done.
4. MCP server: eight read-only tools over stdio and HTTP, owner-code sign-in for the
   connector. Done. WebDAV fast path still to do.
5. Self-host kit: `olat-mcp setup` in Cloud Shell, pre-filled connector link, tested
   by a second student.
6. Default setup without a terminal: the TypeScript port as each student's Cloudflare
   Worker, the deploy button, the setup page and the browser extension.
7. Releases on GitHub Container Registry, PyPI and the MCP Registry.

Open questions being measured along the way: OLAT's real idle timeout at UZH, and whether lms.uzh.ch serves requests from Google Cloud's Zurich region.
