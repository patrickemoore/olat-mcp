# Development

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
`tofu fmt`, `tofu validate` and `tflint` on `infra/`, `npm run check` in `ts/` (the
TypeScript server) and a build of its container image (`Dockerfile.ts`) with a smoke test.
It fails on any lint finding, formatting difference, type error, failing test, dead code,
unused dependency, or branch coverage below 90%. Ruff runs with every rule enabled and mypy
runs in strict mode; the few exceptions are listed in `pyproject.toml` with a reason.
To keep modules small, files may have at most 100 lines and functions at most 20
(`scripts/check_size.py`). Commits are checked too: every commit must be authored and
committed by the maintainer and carry no trailers.
Dependabot keeps actions, Python and npm packages, the base image and the Google provider
current. Every push to `main` and every version tag publishes the container image to
`ghcr.io/patrickemoore/olat-mcp`. Since the TypeScript port, that image is the TypeScript
server (`Dockerfile.ts`, run as `serve --http`); the Python package stays on PyPI for the
setup and login commands. `olat-mcp setup` deploys the image tagged with its own version,
by digest, so an instance changes server only when it is set up again from a newer release.
On a version tag, the publish job also checks that `ts/src/version.ts` names the same version.

## Contract

What the OpenTofu configuration in `infra/` takes and gives, and the environment the server
reads. `uvx olat-mcp setup` fills these in; set them yourself only for a manual apply.

Variables (`infra/variables.tf`):

| Variable | Default | Meaning |
| --- | --- | --- |
| `project_id` | none | Your Google Cloud project that hosts the instance |
| `billing_account` | none | Billing account ID linked to the project, used for the budget |
| `region` | `europe-west6` | Region for Cloud Run and Firestore (Zurich) |
| `image` | `patrickemoore/olat-mcp:latest` | Container image on ghcr.io; setup passes the release's digest |
| `budget_amount` | `5` | Monthly limit in your billing currency; at 100 percent billing is unlinked |

Outputs (`infra/outputs.tf`):

| Output | Meaning |
| --- | --- |
| `project_id` | Project to pass to `olat-mcp login --project` |
| `service_url` | Public URL of the instance |
| `mcp_url` | The MCP endpoint, `service_url` plus `/mcp` |
| `claude_connector_link` | Opens Claude's Add custom connector dialog filled in |
| `owner_code` | The sign-in code (sensitive: `tofu output -raw owner_code`) |

Environment read by the TypeScript server (`ts/src/hosts/`):

| Name | Used on | Meaning |
| --- | --- | --- |
| `OLAT_MCP_BASE_URL` | All hosts | Public origin of the instance; optional on Vercel and Workers, which fall back to their own address |
| `OLAT_MCP_OWNER_CODE` | All hosts | Owner code; optional where the page claims one with `POST /claim` |
| `OLAT_MCP_SESSION_KEY` | All hosts | Master key for sealing the session; generated and kept in the store if unset |
| `OLAT_MCP_KV` | Cloudflare | KV namespace binding, not a variable |
| `OLAT_MCP_KEEPALIVE_SERVICE_ACCOUNT` | Cloud Run | Account whose token `/keepalive` accepts |
| `OLAT_MCP_BUDGET_SERVICE_ACCOUNT` | Cloud Run | Account whose token `/budget` accepts |

The Vercel host also reads the database Upstash adds (`KV_REST_API_URL` and
`KV_REST_API_TOKEN`, or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`).

## Testing and verification

Tests never contact lms.uzh.ch. They run in three layers, all in CI:

- **Unit tests** for each parser and the HTTP safety rules, on small synthetic pages.
- **End-to-end tests** (`tests/e2e/`) build the real MCP server, call every tool through a
  real MCP client, and let the real OLAT client underneath talk to a fake lms.uzh.ch
  (`tests/fake_olat/`). The fake mimics one student account: the `window.name` reload page,
  course menus with collapsed branches, single pages in iframes, folder downloads, forum
  threads, event answers wrapped in HTML as the real site sends them, the personal feeds and
  session expiry. Its pages are synthetic, with made-up names and ids, so no personal data
  ends up in this public repository. It fails a test on any request the client should never
  send, such as a GET to a component URL or an event off the read-only allow-list.
- **Setup page and extension** (`web/`, `tests/web/`): Biome, strict TypeScript checks and
  `node --test` with 90% coverage, then Playwright drives the page and the unpacked
  extension in headless Chromium against a fake Worker. Run them with
  `cd web && npm ci && npm run check` and `uv run pytest -m browser tests/web`. See
  [setup without a terminal](no-terminal.md).
- **Container smoke test** (`scripts/ts_container_smoke.py`) starts the built image with
  Cloud Run's settings and its store pointed at a stand-in Firestore emulator
  (`FIRESTORE_EMULATOR_HOST`, served by `scripts/ts_fake_firestore.py`). It checks that
  `/mcp` asks for a token, that `/keepalive`, `/budget` and `/session` refuse
  unauthenticated calls, that `/session` takes the owner code, and that the owner-code
  OAuth flow ends in a working `initialize`, with all state kept in "Firestore".

Because the fake site can only be as right as our idea of OLAT, two checks run against the
real lms.uzh.ch with your own account. Neither runs in CI, and neither stores anything.

1. **Browser check** (no install needed): sign in to lms.uzh.ch, open the developer console
   on any OLAT page, paste [`scripts/browser_check.js`](../scripts/browser_check.js) and press
   Enter. It makes the same read-only requests as the tools and prints PASS or FAIL per
   check, with counts only, so the output is safe to share in an issue.
2. **Client smoke test**: after `olat-mcp login`, run `uv run python scripts/live_smoke.py`.
   It runs every client call once with the saved session (or a `JSESSIONID` in
   `OLAT_JSESSIONID`) and prints a short report to compare with what the browser shows.
   Tests marked `live` can be run the same way with `uv run pytest -m live`.

Last verified against lms.uzh.ch on 9 December 2026 (OpenOLAT as run by UZH, HS 2026,
one student account with seven courses), browser check:

| Check | Result |
| --- | --- |
| Course list, finished-courses tab | PASS (7 courses, 0 finished) |
| Course menus | PASS (node types seen: course, blog, page, structure, folder, forum, contact, info, video, enrolment, document) |
| Single page in an iframe | PASS (served from `/m/` as HTML) |
| Folder table and download event | PASS |
| Forum thread (select event) | PASS |
| Personal RSS feed (subscriptions tab event) | PASS (works without cookies) |

That first live run found three bugs the synthetic pages had hidden, all fixed since: OLAT
answers events with its commands wrapped in a small HTML page rather than plain JSON (which
broke downloads, forum threads, finished courses and the feed lookup); a menu link's
`title` often holds the node's description rather than its name; and document nodes use a
file-type icon. Two limits it showed: items in the personal RSS feed carry no dates, and
document nodes show their PDF in a viewer the tools do not read yet.

## Running ops from GitHub Actions

The **Ops** workflow (`.github/workflows/ops.yml`) runs one shell command with gcloud,
tofu and uv signed in to your project, so a redeploy or a check needs no laptop. Grant it
once in Cloud Shell with `bash scripts/ops-access.sh PROJECT_ID OWNER/REPO`. That creates
a workload identity pool that trusts only manual runs of `ops.yml` in that repository,
and a service account with Owner on the project plus Billing Account User and Billing
Account Costs Manager on its billing account (budgets and relinking billing live there).
No key is created. Run the workflow from the Actions tab with the project ID, the
project number the script prints, and a command such as
`uvx --from . olat-mcp setup --project "$PROJECT"`. Remove the grant with the same script
and `--revoke`.
