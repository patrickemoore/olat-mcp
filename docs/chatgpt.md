# Using olat-mcp with ChatGPT

Your own instance (see [Setup](../README.md#setup)) works as a custom
MCP server in ChatGPT as well as in Claude. Both can be connected at the same time.

## Setup

ChatGPT lets you add custom MCP servers on Pro (read-only tools only, which is all
olat-mcp has), Business, Enterprise and Edu plans. Adding one works only on chatgpt.com in
a browser, not in the mobile app.

1. Deploy your Worker and connect it on the setup page (steps 1 to 3). Keep the **MCP URL**
   (`https://olat-mcp.<you>.workers.dev/mcp`) and the **owner code** the page showed. On
   Google Cloud, `olat-mcp setup` prints both.
2. On [chatgpt.com](https://chatgpt.com), open **Plugins**, press **Add** and choose **Add
   custom MCP server**. If that option is missing, your plan or workspace doesn't allow
   custom servers.
3. Name it `OLAT`, paste the MCP URL, choose **OAuth** and leave the client fields empty:
   ChatGPT registers itself with your instance.
4. Accept the warning and create the plugin. A page from your instance opens and asks for
   the owner code; enter it, and ChatGPT lists the tools. Install the plugin.
5. In a chat, pick the OLAT plugin and ask, for example, "What's new in my courses this
   week?" For deep research, enable OLAT as a source.

Every tool is marked read-only, so ChatGPT doesn't ask before each call. If ChatGPT says
it was signed out, open the plugin's settings and reconnect; it asks for the owner code again.

## What ChatGPT expects, and how olat-mcp meets it

| ChatGPT expects | olat-mcp |
| --- | --- |
| A public HTTPS URL speaking streamable HTTP or SSE | Streamable HTTP at `/mcp` on Cloud Run |
| OAuth 2.1: protected resource metadata (or a `WWW-Authenticate` header on 401), authorization server metadata, PKCE with `S256` | FastMCP's OAuth routes; the 401 names the metadata URL |
| Client registration by Client ID Metadata Documents or dynamic registration | Dynamic registration; clients are kept in Firestore so a cold start doesn't sign ChatGPT out |
| Its redirect URI, `https://chatgpt.com/connector_platform_oauth_redirect` or `https://chatgpt.com/connector/oauth/{id}` | Any registered redirect URI is accepted; the owner-code page names the host it sends you back to |
| The `resource` parameter on authorize and token requests | Accepted and kept in the token |
| `readOnlyHint` on tools that only read, or a confirmation before every call | Set on every tool |
| For deep research: `search(query)` returning `{results: [{id, title, url}]}` and `fetch(id)` returning `{id, title, text, url, metadata}`, both as JSON text and `structuredContent` | The `search` and `fetch` tools; `url` is the OLAT page, so ChatGPT can cite it |

`search` looks through your current courses: menu titles, the text of single pages, the
names of files in folders (subfolders included, up to 40 folder pages per node) and forum
thread titles. Thread posts are not read, because opening a thread marks it as read on OLAT.
A result must match some of the query's words by itself; words in its title count double,
and words in its course's name then rank it higher. Building a course's index takes one
request per page, folder and forum, so the first search can take half a minute; the index
stays in memory for 30 minutes. Ids are `COURSE`, `COURSE/NODE`, `COURSE/NODE/file/PATH` or
`COURSE/NODE/thread/N`, checked against that pattern (file paths are checked again by the
client), so `fetch` can't be pointed at anything else. `fetch` on a file returns its text, up
to about 25,000 tokens; `read_file` reads the rest.

Sources (December 2026): OpenAI's [Building MCP servers](https://developers.openai.com/api/docs/mcp),
[Add custom MCP server](https://developers.openai.com/api/docs/guides/developer-mode),
[Authentication](https://developers.openai.com/plugins/build/auth) and
[Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

## How it is verified

- `tests/server/test_chatgpt_contract.py` checks, through a real MCP client, that `search`
  and `fetch` take one string each and return OpenAI's shapes as JSON text and structured
  content, and that every tool carries `readOnlyHint`.
- `tests/e2e/test_e2e_research.py` runs `search` and `fetch` against the fake lms.uzh.ch.
- `tests/server/hosted/test_chatgpt_oauth.py` connects to the hosted server the way
  ChatGPT does: from the 401 to the protected resource and authorization server metadata,
  dynamic registration with each of ChatGPT's redirect URIs, PKCE with `resource`, the
  owner-code page, the token and refresh calls, then `initialize` and `tools/list` with
  the token, and a forged token answered with a 401 that points back to sign-in.
