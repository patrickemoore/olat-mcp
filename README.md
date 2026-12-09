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

Every tool is read-only.

| Tool | What it returns |
| --- | --- |
| `list_courses` | Your courses, with their keys |
| `course_tree` | A course's menu: each node's id, title and type |
| `read_node` | A course page, info or news node as Markdown |
| `list_folder` | The files and subfolders of a folder node |
| `read_file` | The text of a PDF, slide deck, Word or Excel file, notebook or text file, in parts if long |
| `download_file` | Saves a file to your Downloads folder (only when it runs on your computer) |
| `forum_threads` | A forum's threads, newest activity first |
| `read_thread` | The posts of one forum thread |
| `whats_new` | Recent files, posts and news from the courses you subscribe to |
| `changes` | New or updated threads, files and pages since a time |
| `deadlines` | Task and test deadlines, soonest first, with your status |
| `grades` | Results and feedback for tasks, tests and assessments |
| `session_status` | Whether your OLAT session still works |
| `search`, `fetch` | Find pages, files and threads by words, and read one in full (used by ChatGPT's deep research) |

Courses can be named by key or by part of the title ("ATAI"). Every result links back to the
OLAT page. When the session runs out, the tools say to run `olat-mcp login`.

OLAT's REST API is closed to students, so olat-mcp uses the normal web pages with your session
cookie, like a browser would. It only fetches stable links, one request at a time.

## Setup

You need a UZH edu-ID. The terminal setups also need
[uv](https://docs.astral.sh/uv/getting-started/installation/)
(on Windows: `powershell -c "irm https://astral.sh/uv/install.ps1 | iex"`).

### On your computer

1. Install it:
   ```sh
   uv tool install "olat-mcp[login]"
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

### Without a terminal (preview)

Open the [setup page](https://patrickemoore.github.io/olat-mcp/), add its browser extension,
sign in with Google and click Add to Claude. It creates the same Google Cloud instance as the
steps below, and the extension signs it in to OLAT whenever you sign in to lms.uzh.ch. How it
works and what is still pending: [docs/no-terminal.md](docs/no-terminal.md).

### On Google Cloud (works with your computer off)

You need a Google account with billing set up. Google asks for a card even for the free tier.

1. Open [Cloud Shell](https://shell.cloud.google.com/?show=terminal) (click Authorize if it
   asks) and paste this. It creates a project, links billing and deploys with a hard
   spending limit:
   ```sh
   uvx olat-mcp setup
   ```
2. It ends by printing one command. Copy it into a terminal on your own computer (it needs
   uv, see above) and run it. Sign in with edu-ID in the window that opens.
3. Your browser then opens Claude's "Add custom connector" dialog. Click Add, then Connect.

The printed command carries your owner code, the key to your instance, so keep it private;
nothing needs typing. In another browser, or in ChatGPT (see [docs/chatgpt.md](docs/chatgpt.md)),
you are asked for the owner code, which setup also prints. When OLAT signs you out, run the
command again. To remove everything, delete the Google Cloud project.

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
[design decisions](docs/design.md), [development and live verification](docs/development.md),
[alternatives and why this exists](docs/alternatives.md),
[setup without a terminal](docs/no-terminal.md).

## Disclaimer

Unofficial. Not affiliated with or endorsed by UZH or frentix/OpenOlat; their names and
trademarks belong to their owners. Provided as is, with no warranty. You are responsible for
following UZH's rules and the edu-ID terms. Nothing here is legal advice. See
[docs/disclaimer.md](docs/disclaimer.md).

## License

Apache License 2.0. See [LICENSE](LICENSE).
