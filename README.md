# olat-mcp

[![CI](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.12%20%7C%203.13-blue)](pyproject.toml)

An [MCP](https://modelcontextprotocol.io) server for OLAT at the University of Zurich
([lms.uzh.ch](https://lms.uzh.ch), which runs OpenOLAT). It lets an MCP client list your
courses, browse course menus, read pages and folders, and download files, using your own
OLAT session.

Status: early development. Nothing here is usable yet.

This is a personal project by a UZH student. It is not affiliated with or endorsed by the
University of Zurich or frentix.

## Getting started

olat-mcp is not usable yet. These are the steps it is being built around; this section will
be kept in sync as each piece lands.

You need a UZH edu-ID that can sign in to [lms.uzh.ch](https://lms.uzh.ch) and an MCP
client such as Claude Desktop.

### Run it on your own computer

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

### Run it in your own Google Cloud project

This lets you use it from your phone or claude.ai without your computer being on. It runs
as your own Cloud Run service in your own Google Cloud project and, for one user, stays
inside Google Cloud's free tiers (see [Cost](#cost)).

You need [OpenTofu](https://opentofu.org/docs/intro/install/) 1.11 or newer, the
[gcloud CLI](https://cloud.google.com/sdk/docs/install) and a Google Cloud billing account.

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
   cd infra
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
   take `tofu output -raw mcp_url`. For Claude, open claude_connector_link:
   `tofu output -raw claude_connector_link`.

When OLAT signs you out, run step 5 again. To update, run `tofu apply` with
`-var image=patrickemoore/olat-mcp:VERSION`. To remove everything, run `tofu destroy`.

The client secret is passed as an ephemeral variable, so it goes to Secret Manager but never
into the OpenTofu state. The state does hold the generated session key, so keep it on your
own machine.

#### Cost

Everything is sized to stay inside the free tiers for one user, so the expected bill is
zero. Monthly free allowances are per billing account.

| Piece | Setting | Free tier | Expected use |
| --- | --- | --- | --- |
| Cloud Run | scale to zero, at most 1 instance, 1 vCPU, 512 MiB, request-based billing | 180,000 vCPU-s, 360,000 GiB-s, 2 M requests | Keep-alive ~3,000 requests, a few thousand vCPU-s |
| Cloud Scheduler | 1 job, every 15 minutes | 3 jobs | 1 job |
| Firestore | `(default)` database, native mode | 1 GiB, 50k reads and 20k writes a day | One session document and OAuth clients |
| Secret Manager | 2 secrets, 1 version each | 6 active versions, 10k accesses | 2 versions, a few accesses per cold start |
| Artifact Registry | remote repo caching the image from ghcr.io, keeps 2 versions | 0.5 GB storage | ~0.1 GB |

A budget alert (default 5 in your billing currency) emails you at 50, 90 and 100 percent.
Google Cloud has no hard spending cap. Requests without a valid GitHub sign-in are rejected
before any OLAT call, and the alert is there to catch anything unexpected.

## Design

These are the decisions the code is built around, and why.

**Web session over plain HTTP, no browser.** OLAT's REST API (`/restapi/`) returns 403 to
students, on and off the UZH network, so it is not an option. The web UI works from
anywhere with a session cookie, and course nodes have stable deep links
(`/auth/RepositoryEntry/<key>/CourseNode/<id>`). The client is `httpx` plus an HTML parser
(`selectolax`). A browser (Playwright) is used only for the one-time edu-ID sign-in, because
that flow needs JavaScript and sometimes MFA.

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

**Side effects of reading.** Reading is not perfectly invisible to OLAT: opening a course
node can count as a visit for learning-path courses, and opening a forum thread marks it
as read, exactly as in the browser.

**Token feeds.** OLAT's personal RSS feed of subscription news (`/rss/personal/...`) and the
iCal calendar feed (`/ical/...`) work without a session, so news and calendar keep working
after the session expires. Their URLs contain a secret token and are stored like the
session.

**Read-only.** Version 1 has no tools that change anything on OLAT. If write tools (forum
posts, uploads) are ever added they will be opt-in and confirmed per action.

**Your instance, your session.** Each student runs their own copy: either locally over
stdio, or as their own Cloud Run service in their own Google Cloud project, deployed with
the OpenTofu config in `infra/`. Nobody operates a shared service, so no one else ever holds
your OLAT session. Locally the session cookie is kept in the operating system's credential
store via `keyring` (Windows Credential Manager, macOS Keychain, Secret Service on Linux);
on Cloud Run it is stored encrypted in your own project and never logged. Your edu-ID password is never seen
or stored.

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

**WebDAV when available.** On the UZH network or VPN, OLAT's WebDAV endpoint is used for
folder listings and downloads if you have set a WebDAV password. It is detected
automatically; the server never asks you to connect to the VPN.

**Polite to the server.** One request at a time, at least half a second apart, and only for
what you ask for; no crawling. Course material is never shared between users, since some courses
forbid redistribution.

**No shared hosted service.** A service run by one person for many students would need
students to hand their OLAT session to a third party, which UZH's IT regulations and the
SWITCH edu-ID terms of use do not allow. Per-student deployment avoids that, and keeps the
cost within Google Cloud's free tier for one user.

**Published as packages, not as a service.** Releases will go to the official
[MCP Registry](https://registry.modelcontextprotocol.io) as
`io.github.patrickemoore/olat-mcp`, pointing at a container image on GitHub Container
Registry and a PyPI package for local use. There is no shared server URL to list. After
deploying, `tofu apply` will print a link that opens Claude's "Add custom connector" dialog
pre-filled with your own instance's URL. This tool is not in Anthropic's Claude connector
directory: the directory requires listed servers to call only endpoints their author owns
or controls, and this one calls OLAT, which belongs to UZH.

## Architecture

```mermaid
flowchart LR
    client[MCP client] -- stdio or HTTPS --> server[olat-mcp server]
    server --> core[OLAT client: httpx + selectolax]
    core -- session cookie, safe GETs --> olat[(lms.uzh.ch)]
    core -. WebDAV, on UZH network only .-> olat
    signin[One-time edu-ID sign-in in a browser] -- session cookie --> store[(keyring, or encrypted in your own GCP project)]
    store --> core
```

## UZH rules and how this tool stays inside them

This is how I read the rules that apply at UZH. It is my reading, not legal advice and not a statement from UZH.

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

1. One instance per student, on Cloud Run in your own Google Cloud project. There is no shared service.
2. Sign-in happens only in your browser. There is no automatic re-login on the server: when the OLAT session ends, you sign in again and hand over the new session.
3. The session cookie is Fernet-encrypted in your own Firestore, with a key only your service can read, and is never logged.
4. The MCP endpoint needs authentication bound to you. Don't share its URL or token.
5. Read-only. Keep-alive is one light request at an interval well under OLAT's idle timeout.
6. No course files or pages are stored at rest in the cloud.
7. To revoke, delete the stored session or sign out of OLAT.
8. Default region is europe-west6 (Zurich).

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
Dependabot keeps actions, Python packages, the base image and the Google provider current.
Every push to `main` and every version tag publishes the container image to
`ghcr.io/patrickemoore/olat-mcp`.

Tests never contact lms.uzh.ch. Tests that need a real signed-in session are marked `live`,
are skipped by default, and can be run locally with `uv run pytest -m live`.

## License

Apache License 2.0. See [LICENSE](LICENSE).
