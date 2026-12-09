# olat-mcp

[![CI](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.12%20%7C%203.13-blue)](pyproject.toml)

An [MCP](https://modelcontextprotocol.io) server for OLAT at the University of Zurich
([lms.uzh.ch](https://lms.uzh.ch), which runs OpenOLAT). It lets an AI assistant such as
Claude or ChatGPT list your courses, browse course menus, read pages, forums and folders, download
files and tell you what changed since you last looked, using your own OLAT session.

You can run it on your own computer, or as your own small service on Google Cloud so it
also works from your phone while your computer is off. Either way it is yours alone: there
is no shared server, and it costs nothing to run for one student.

**Status:** early development. The OLAT client, the `olat-mcp login` sign-in and the
OpenTofu deployment exist; the MCP server and its tools are being built. See [Roadmap](#roadmap).

This is a personal project by a UZH student. It is not affiliated with or endorsed by the
University of Zurich or frentix.

<!-- mcp-name: io.github.patrickemoore/olat-mcp -->

## Contents

- [What it can do](#what-it-can-do)
- [Getting started](#getting-started)
- [How it works](#how-it-works)
- [Design decisions](#design-decisions)
- [Security and privacy](#security-and-privacy)
- [UZH rules and how this tool stays inside them](#uzh-rules-and-how-this-tool-stays-inside-them)
- [Cost](#cost)
- [Roadmap](#roadmap)
- [Development](#development)

## What it can do

Version 1 is read-only. These are the tools an MCP client gets:

| Tool | What it returns |
| --- | --- |
| `list_courses` | Your courses with name, semester and key; finished courses on request |
| `course_tree` | A course's menu as a tree of nodes with ids, titles and types |
| `read_node` | The text of a page, info or news node, as Markdown |
| `list_folder` | Files and subfolders in a folder node, with size, type and dates |
| `read_file` | The text of a PDF, PowerPoint (.pptx), Word (.docx), Jupyter notebook, HTML or text file, in parts for long files |
| `download_file` | Saves a file to `~/Downloads/OLAT`; only offered when it runs on your computer |
| `whats_new` | New files, forum posts and news from your subscriptions, optionally since a time |
| `forum_threads`, `read_thread` | Forum thread lists and posts |
| `search`, `fetch` | Courses and pages whose titles match some words, and the full text of one; the pair ChatGPT's deep research uses |

Courses can be named by key or by a rough title ("ATAI"). Every result includes a link back
to the OLAT page, so you can check the source. A `calendar` tool backed by OLAT's calendar
feed is planned for 1.1. To use it from ChatGPT, see [docs/chatgpt.md](docs/chatgpt.md).

## Getting started

olat-mcp is not usable yet. These are the steps it is being built around, and this section
is kept in sync as each piece lands.

You need a UZH edu-ID that can sign in to [lms.uzh.ch](https://lms.uzh.ch) and an MCP
client such as Claude Desktop or claude.ai.

### Option 1: run it on your own computer

The quickest setup. It only works while your computer is on.

1. Install [uv](https://docs.astral.sh/uv/getting-started/installation/). On Windows:
   `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"`.
2. Install olat-mcp with the sign-in helper:
   ```sh
   uv tool install "olat-mcp[login] @ git+https://github.com/patrickemoore/olat-mcp"
   ```
3. Sign in once. A browser window (Edge or Chrome, whichever you have) opens on
   lms.uzh.ch; sign in with edu-ID as usual. The session is saved in your operating
   system's credential store.
   ```sh
   olat-mcp login
   ```
   If neither browser is installed, run
   `uv tool run --from "olat-mcp[login] @ git+https://github.com/patrickemoore/olat-mcp" playwright install chromium`
   once and try again.
4. Add the server to your MCP client. For Claude Desktop, open Settings, Developer, Edit
   Config, and add:
   ```json
   {
     "mcpServers": {
       "olat": { "command": "olat-mcp", "args": ["serve"] }
     }
   }
   ```
5. Restart the client and ask something like "what's new in my OLAT courses?".

When OLAT signs you out, run `olat-mcp login` again. `olat-mcp logout` deletes the stored
session.

### Option 2: run it in your own Google Cloud project

This lets you use it from your phone or claude.ai with your computer off. It runs as your own
Cloud Run service in your own Google Cloud project and, for one student, stays within Google
Cloud's free tier (see [Cost](#cost)).

You need [OpenTofu](https://opentofu.org/docs/intro/install/) 1.11 or newer, the
[gcloud CLI](https://cloud.google.com/sdk/docs/install), olat-mcp installed locally (steps 1
and 2 of Option 1), a Google Cloud billing account (Google asks for a card even for
free-tier use) and a GitHub account to sign in to your instance. Setup takes about 20
minutes.

1. Create a project and link billing:
   ```sh
   gcloud auth login
   gcloud auth application-default login
   gcloud projects create olat-mcp-YOURNAME
   gcloud billing accounts list
   gcloud billing projects link olat-mcp-YOURNAME --billing-account=BILLING_ACCOUNT_ID
   gcloud auth application-default set-quota-project olat-mcp-YOURNAME
   ```
2. Find your service URL. It is fixed before anything is deployed:
   `https://olat-mcp-PROJECT_NUMBER.europe-west6.run.app`, where the project number comes
   from `gcloud projects describe olat-mcp-YOURNAME --format='value(projectNumber)'`.
3. Create a GitHub OAuth app at
   [github.com/settings/developers](https://github.com/settings/developers) with that URL
   as the homepage and `SERVICE_URL/auth/callback` as the callback URL. Generate a client
   secret.
4. Deploy:
   ```sh
   git clone https://github.com/patrickemoore/olat-mcp
   cd olat-mcp/infra
   cp example.tfvars terraform.tfvars   # then fill it in
   export TF_VAR_github_client_secret=YOUR_CLIENT_SECRET
   tofu init
   tofu apply
   ```
5. Sign in to OLAT once from your computer. A browser opens as above; afterwards your OLAT
   session is stored, encrypted, in your project's Firestore, using the Google credentials
   you deployed with:
   ```sh
   uv tool install "olat-mcp[login,cloud] @ git+https://github.com/patrickemoore/olat-mcp"
   olat-mcp login --project $(tofu output -raw project_id)
   ```
   `olat-mcp logout --project ...` deletes it again.
6. Add your instance to your MCP client and sign in with GitHub when asked. Other clients
   take `tofu output -raw mcp_url`. For Claude, open the link that
   `tofu output -raw claude_connector_link` prints.

When OLAT signs you out, run step 5 again. To update, run `tofu apply` with
`-var image=patrickemoore/olat-mcp:VERSION`. To remove everything, run `tofu destroy`.

The client secret is passed as an ephemeral variable, so it goes to Secret Manager but never
into the OpenTofu state. The state does hold the generated session key, so keep it on your
own machine.

## How it works

### Components

One Python package and one container image serve both setups. Only the transport and the
place the session is kept differ.

```mermaid
flowchart TB
    subgraph clients[MCP clients]
        desktop[Claude Desktop]
        web[claude.ai, mobile app]
    end

    subgraph laptop[Your computer]
        login["olat-mcp login<br/>(Playwright, one-time)"]
        local["olat-mcp serve<br/>(stdio)"]
        keyring[(OS credential store)]
    end

    subgraph gcp[Your Google Cloud project, europe-west6]
        run["Cloud Run: olat-mcp<br/>(HTTP, scale to zero, max 1)"]
        fs[(Firestore:<br/>encrypted session)]
        sm[(Secret Manager:<br/>keys, OAuth secret)]
        sched[Cloud Scheduler:<br/>keep-alive every 15 min]
    end

    olat[(lms.uzh.ch)]
    github[GitHub OAuth]

    desktop -- stdio --> local
    local --> keyring
    local -- safe GETs --> olat

    web -- HTTPS + OAuth --> run
    run -. sign-in check .-> github
    run --> fs
    run --> sm
    sched -- OIDC --> run
    run -- safe GETs --> olat

    login -- session cookie --> keyring
    login -- encrypted session cookie --> fs
```

Inside the package the layers are kept separate, so the OLAT client can be tested without
MCP and the server without OLAT:

| Package | Responsibility |
| --- | --- |
| `olat_mcp.client` | OLAT client: `httpx` session, request pacing, HTML parsing with `selectolax`, calendar and RSS feeds |
| `olat_mcp.storage` | Loads and saves the session cookie: OS keyring locally, Fernet-encrypted Firestore in the cloud |
| `olat_mcp.server` | FastMCP tools over stdio or HTTP; GitHub sign-in and an allowlist of one login in the cloud |
| `olat_mcp.cli` | `olat-mcp login`, `logout`, `serve`, `--version` |

Tests mirror this layout under `tests/`.

### Signing in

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
    participant Store as Keyring or your Firestore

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

### Answering a request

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

If the session has expired, the tool says so and asks you to run `olat-mcp login` again.
The calendar and subscription feeds use their own tokens, so calendar entries and most of
`whats_new` keep working in the meantime.

## Design decisions

These are the decisions the code is built around, and why.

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
before it is sent: a folder row's download button, opening a forum thread, the "Finished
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
`.docx` are zip files whose text runs are read directly, so there is no Office library and no
XML parser for a hostile file to attack. Long files come back in parts of about 5,000 tokens,
and the text of the last few files stays in memory for 10 minutes so reading part 2 doesn't
download again. Scanned PDFs without a text layer and old `.ppt`/`.doc` files are not read.

**Read-only.** Version 1 has no tools that change anything on OLAT. If write tools (forum
posts, uploads) are ever added they will be opt-in and confirmed per action. Reading is not
perfectly invisible to OLAT, though: opening a course node can count as a visit in
learning-path courses, and opening a forum thread marks it as read, exactly as in the
browser.

**Your instance, your session.** Each student runs their own copy, locally over stdio or as
their own Cloud Run service in their own Google Cloud project. Nobody operates a shared
service, so no one else ever holds your OLAT session. An operator-run service was considered,
including one inside a confidential-computing enclave, and dropped: it still means handing
your session to someone else's service, which UZH's rules don't allow, and the enclave alone
would cost about USD 48 a month.

**Cloud Run, scaled to zero.** A server that runs only while it answers a request fits a
tool used a few times a day. With a maximum of one instance, a bug can't scale into a bill.
Everything is deployed with OpenTofu from `infra/`, so the setup is reviewable and can be
removed with one command. If lms.uzh.ch ever refuses Google Cloud's IP addresses, the same
container runs on a small VPS (about EUR 6 a month) instead.

**Stateless server, state in managed stores.** Cloud Run keeps nothing between cold starts,
so the session cookie, the OAuth client registrations and the encryption keys live in
Firestore and Secret Manager. Claude stays connected across cold starts.

**Keep-alive instead of re-login.** OLAT ends idle sessions after a couple of hours. A Cloud
Scheduler job sends one light authenticated request every 15 minutes, so a session lasts as
long as OLAT allows. The service is public at the network level, so the `/keepalive` route
checks the scheduler's Google-signed OIDC token (signature, audience and service account)
itself, and answers 503 once the OLAT session is gone. There is deliberately no automatic
re-login on the server, since that would mean storing edu-ID credentials.

**GitHub sign-in for the connector.** Claude's custom connectors use OAuth. FastMCP's GitHub
provider gives that for free, and an allowlist of exactly one GitHub login means only you can
use your instance, even if someone finds its URL. The check sits in the token verifier, which
runs on every request, so any other account gets HTTP 401 before a tool is even listed. The
OAuth state is Fernet-encrypted in Firestore, and the token-signing and storage keys are
derived from the one session key with HKDF, so the deployment needs no extra secrets.

**Sign-in in your own browser, and only the OLAT session leaves it.** `olat-mcp login`
opens Edge or Chrome (Playwright, falling back to its own Chromium) on lms.uzh.ch in a
fresh, throw-away profile. You sign in with edu-ID there, MFA included; the program never
sees your password or codes. Once OLAT shows a signed-in page, it copies out only the
cookies for `lms.uzh.ch`, closes the browser, and with it discards every edu-ID cookie. It
then checks that the session works from plain HTTP before storing it. Locally it goes to
the keychain. With `--project` it is Fernet-encrypted and written to one Firestore document
in your own Google Cloud project, using your own `gcloud` credentials; the key is in Secret
Manager, readable only by you and your Cloud Run service. So the public service has no
upload endpoint at all. Playwright and the Google libraries are optional extras (`login`,
`cloud`), so the server image does not carry a browser driver.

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
This tool is not in Anthropic's Claude connector directory: the directory requires listed
servers to call only endpoints their author owns or controls, and this one calls OLAT,
which belongs to UZH.

## Security and privacy

What is stored, where, and who can read it:

| Data | Where | Protection |
| --- | --- | --- |
| edu-ID password, MFA codes, edu-ID cookies | Nowhere | Typed only into the edu-ID page in your browser |
| OLAT session cookie (local) | OS credential store | Windows Credential Manager, macOS Keychain or Secret Service |
| OLAT session cookie (cloud) | Firestore in your project | Fernet-encrypted; key in Secret Manager, readable only by the service's account; never logged |
| Calendar and RSS feed tokens | Same as the session cookie | Same as the session cookie |
| GitHub OAuth client secret, session encryption key | Secret Manager in your project | Readable only by the service's account and you; the client secret never enters the OpenTofu state |
| Course pages and files | Not stored in the cloud | Streamed through; a short in-memory cache only |

Threats considered, and how they are handled:

| Threat | Mitigation |
| --- | --- |
| Someone finds your service URL | Every request needs a GitHub sign-in, and only your login is allowed |
| Someone gets read access to your Firestore | The cookie is encrypted with a key they also need from Secret Manager |
| The session cookie leaks anyway | It only works for OLAT, expires when OLAT ends the session, and can be revoked by signing out of OLAT |
| Prompt injection in course pages, files or forum posts | Tool output is marked as untrusted content; there are no write tools to abuse |
| A bug or abuse runs up costs | Maximum of one instance, USD 5 budget alert |
| Course material ends up in this repository | Test fixtures are synthetic HTML; tests never contact lms.uzh.ch |
| Leaked secrets in the repository | Nothing secret is committed; CI deploys without key files |

To revoke access at any time, sign out of OLAT in your browser, or delete the stored session
(`olat-mcp logout`, or `tofu destroy` for the cloud setup).

## UZH rules and how this tool stays inside them

This is how I read the rules that apply at UZH. It is my reading, not legal advice and not a
statement from UZH.

| Rule | What it says | How olat-mcp handles it |
| --- | --- | --- |
| [REIM](https://zi.uzh.ch/dam/jcr:3a941333-9e3b-4b63-972d-aec488f79d6c/REIM_2024-11-05.pdf) § 20 (1) | Passwords and other means of authentication, including tokens and keys, must not be passed on; passwords are stored encrypted | Your OLAT session cookie and feed tokens stay in your own Google Cloud project, encrypted. Nobody else runs your instance or holds your session |
| REIM § 20 (2) | Keep passwords confidential, don't reuse them | The tool never sees your edu-ID password |
| REIM § 11 (5) | Confidential UZH information only in UZH-approved applications | Course material is not stored in the cloud; it streams through |
| REIM § 24, § 17 | Disrupting servers is misuse; central IT can block accounts | One request at a time, at least 0.5 s apart, only when you ask; no crawling |
| [edu-ID terms](https://eduid.ch/tou) § 5.3 | Username, password and other factors must not be passed on or made accessible to third parties | You sign in with edu-ID in your own browser. Only the lms.uzh.ch session is handed to your instance; edu-ID cookies are never stored |
| edu-ID terms § 5.4 | You are responsible for everything done with your account | You deploy and own your instance |
| [OLAT rules of use](https://zi.uzh.ch/en/support/e-learning-and-examination/regulations/terms-olat-exams.html) | Study and teaching use only; respect copyright and data protection | For your own studies only. Course content is never shared between users |

What this means for the design:

1. One instance per student, on Cloud Run in your own Google Cloud project. There is no
   shared service.
2. Sign-in happens only in your browser. There is no automatic re-login on the server: when
   the OLAT session ends, you sign in again and hand over the new session.
3. The session cookie is Fernet-encrypted in your own Firestore, with a key only your service
   can read, and is never logged.
4. The MCP endpoint needs authentication bound to you. Don't share its URL or token.
5. Read-only. Keep-alive is one light request at an interval well under OLAT's idle timeout.
6. No course files or pages are stored at rest in the cloud.
7. To revoke, delete the stored session or sign out of OLAT.
8. Default region is europe-west6 (Zurich).

The remaining risk is that UZH reads "passing on" to include keeping a token with a cloud
provider at all. In that case Option 1, which runs only on your computer, uses the same code.

## Cost

For one student the cloud setup is expected to cost nothing. Each service it uses has a free
allowance far above what one person's OLAT questions need. Figures are Google's published
free tier as of December 2026; check the linked pages before relying on them.

| Service | Setting | Free allowance | Use for one student, per month |
| --- | --- | --- | --- |
| [Cloud Run](https://cloud.google.com/run/pricing) | Scale to zero, at most 1 instance, 1 vCPU, 512 MiB, request-based billing | 2 million requests, 180,000 vCPU-seconds, 360,000 GiB-seconds | ~3,000 keep-alive requests plus your questions; a few thousand vCPU-seconds |
| [Cloud Scheduler](https://cloud.google.com/scheduler/pricing) | 1 job, every 15 minutes | 3 jobs per billing account | 1 job |
| [Firestore](https://cloud.google.com/free/docs/free-cloud-features) | `(default)` database, native mode | 1 GiB, 50,000 reads and 20,000 writes a day | One session document and the OAuth clients |
| [Secret Manager](https://cloud.google.com/free/docs/free-cloud-features) | 2 secrets, 1 version each | 6 active versions, 10,000 accesses | A few accesses per cold start |
| [Artifact Registry](https://cloud.google.com/free/docs/free-cloud-features) | Remote repository caching the image from ghcr.io, keeps 2 versions | 0.5 GB | ~0.1 GB |
| Cloud Logging | Default retention | 50 GiB | Request logs only |

Expected total: **USD 0**. A budget alert (default 5 in your billing currency) emails you at
50, 90 and 100 percent. Google Cloud has no hard spending cap, so the alert, the one-instance
limit and the GitHub sign-in in front of every OLAT call are what keep a bug or a stranger
from running up a bill.

Free allowances for Cloud Run and Cloud Scheduler are per billing account, so running other
projects on the same account counts against them. If Google Cloud is not an option, the same
container on a small VPS costs about EUR 6 a month.

## Roadmap

1. OLAT client: courses, course tree, node text, folders, downloads, forums, feeds,
   keep-alive. Done.
2. Sign-in: `olat-mcp login` and `logout`, locally or into your own Firestore. Done.
3. Cloud deployment: Cloud Run, Firestore, Secret Manager, Scheduler and budget alert in
   OpenTofu. Done.
4. MCP server: the tools above over stdio and HTTP, GitHub sign-in for the connector,
   WebDAV fast path.
5. Self-host kit: one `tofu apply`, pre-filled connector link, tested by a second student.
6. Releases on GitHub Container Registry, PyPI and the MCP Registry.

Open questions being measured along the way: OLAT's real idle timeout and absolute session
lifetime at UZH, and whether lms.uzh.ch serves requests from Google Cloud's Zurich region.

## Development

Requires [uv](https://docs.astral.sh/uv/) and Python 3.12 or newer.

```sh
uv sync --all-extras
uv run ruff check
uv run ruff format --check
uv run mypy
uv run pytest --cov
```

```sh
uv run vulture          # dead code
uv run deptry src       # unused or undeclared dependencies
```

CI runs all of these on every push and pull request, on Python 3.12 and 3.13, plus
`tofu fmt`, `tofu validate` and `tflint` on `infra/` and a container build with a smoke test.
It fails on any lint finding, formatting difference, type error, failing test, dead code,
unused dependency, or branch coverage below 90%. Ruff runs with every rule enabled and mypy
runs in strict mode; the few exceptions are listed in `pyproject.toml` with a reason.
To keep modules small, files may have at most 100 lines and functions at most 20
(`scripts/check_size.py`). Commits are checked too: every commit must be authored and
committed by the maintainer and carry no trailers.
Dependabot keeps actions, Python packages, the base image and the Google provider current.
Every push to `main` and every version tag publishes the container image to
`ghcr.io/patrickemoore/olat-mcp`.

Tests never contact lms.uzh.ch. End-to-end tests in `tests/e2e/` run the real client
against a fake lms.uzh.ch (`tests/fake_olat/`) that mimics one student account: the
`window.name` reload page, course menus with collapsed branches, folder downloads, forum
threads and the personal feeds. Its pages are synthetic, with made-up names and ids, so no
personal data ends up in this public repository. The fake site fails a test on any request
the real client should never send, such as a GET to a component URL or an event off the
read-only allow-list.

Tests that need a real signed-in session are marked `live`, are skipped by default, and can
be run locally with `uv run pytest -m live`. `scripts/live_smoke.py` runs every client call
once against your own account (the session from `olat-mcp login`, or a `JSESSIONID` in
`OLAT_JSESSIONID`) and prints a short report to compare with what the browser shows.

## License

Apache License 2.0. See [LICENSE](LICENSE).
