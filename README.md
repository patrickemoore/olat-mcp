# olat-mcp

[![CI](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/patrickemoore/olat-mcp/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.12%20%7C%203.13-blue)](pyproject.toml)

An [MCP](https://modelcontextprotocol.io) server for OLAT, the learning platform of the
University of Zurich ([lms.uzh.ch](https://lms.uzh.ch)). It lets Claude, ChatGPT or another MCP client
read your courses, folders, pages and forums, download files and tell you what's new.

It runs on your own computer, or as your own small service on Google Cloud so it also works
from your phone. There is no shared server: every student runs their own copy with their own
OLAT session. For one student it costs nothing.

<!-- mcp-name: io.github.patrickemoore/olat-mcp -->

Read-only. Early development. A personal project, not affiliated with UZH or frentix.

![Architecture: MCP clients talk to olat-mcp on your computer or on Cloud Run, which reads lms.uzh.ch](docs/architecture.svg)

## What it does

`list_courses`, `course_tree`, `read_node`, `list_folder`, `read_file` (the text of PDFs,
slides, Word and Excel files and notebooks, in folders or on their own in the menu), `download_file`, `whats_new`,
`forum_threads`, `read_thread`, `deadlines` (upcoming task and test deadlines across your
courses), `grades` (results and feedback), `changes` (what is new since a date) and
`session_status`, plus `search` and `fetch`, the
pair ChatGPT's deep research uses. When the session runs out, every tool says to run
`olat-mcp login`, so the assistant can tell you in the chat. Courses can be named by key or by part of the title
("ATAI"). Every result links back to the OLAT page.

OLAT's REST API is closed to students, so olat-mcp uses the normal web pages with your session
cookie, like a browser would. It only fetches stable links, one request at a time.

## Setup

You need a UZH edu-ID and [uv](https://docs.astral.sh/uv/getting-started/installation/)
(on Windows: `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"`).

### On your computer

1. Install it:
   ```sh
   uv tool install "olat-mcp[login] @ git+https://github.com/patrickemoore/olat-mcp"
   ```
2. Sign in. Edge or Chrome opens on lms.uzh.ch; sign in with edu-ID as usual.
   ```sh
   olat-mcp login
   ```
3. In Claude Desktop, open Settings, Developer, Edit Config and add:
   ```json
   { "mcpServers": { "olat": { "command": "olat-mcp", "args": ["serve"] } } }
   ```
4. Restart Claude Desktop.

When OLAT signs you out, run `olat-mcp login` again.

### On Google Cloud (works with your computer off)

You need a Google account with billing set up. Google asks for a card even for the free tier.

1. Click the button. Cloud Shell opens; run `./scripts/cloudshell-setup.sh`. It creates a
   project, deploys, and prints your service URL, an owner code and an "Add to Claude" link.

   [![Open in Cloud Shell](https://gstatic.com/cloudssh/images/open-btn.svg)](https://shell.cloud.google.com/cloudshell/editor?cloudshell_git_repo=https://github.com/patrickemoore/olat-mcp&cloudshell_git_branch=main&cloudshell_workspace=.&cloudshell_tutorial=infra/cloudshell.md&show=terminal)

2. On your computer, sign in to OLAT and send the session to your instance:
   ```sh
   uvx --from "olat-mcp[login] @ git+https://github.com/patrickemoore/olat-mcp" olat-mcp login --to SERVICE_URL
   ```
3. Open the "Add to Claude" link and enter the owner code when asked. Using ChatGPT? Add
   the MCP URL as a custom MCP server with OAuth and enter the owner code; see
   [docs/chatgpt.md](docs/chatgpt.md).

When OLAT signs you out, repeat step 2. To remove everything, delete the Google Cloud project.

### Check that it works

Ask Claude "list my OLAT courses". You should see the courses from your OLAT start page, each
with a link. If it says the session has expired, sign in again.

## Security and UZH rules

- Your edu-ID password and MFA codes are typed only into the edu-ID page in your browser.
  olat-mcp keeps only the lms.uzh.ch session cookie.
- On your computer the cookie is in the OS keychain. On Google Cloud it is encrypted in your
  own project, and only someone with your owner code can use your instance.
- Course files and pages are not stored in the cloud.
- Nothing is written to OLAT, and requests are rate-limited.
- Running your own copy keeps you within UZH's IT rules and the edu-ID terms, which forbid
  handing your login to someone else. This is my reading of them, not UZH's.

Details: [security and UZH rules](docs/security.md), [cost](docs/cost.md),
[design decisions](docs/design.md), [development and live verification](docs/development.md).

## License

Apache License 2.0. See [LICENSE](LICENSE).
