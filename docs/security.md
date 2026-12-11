# Security and UZH rules

## What is stored where

What is stored, where, and who can read it:

| Data | Where | Protection |
| --- | --- | --- |
| edu-ID password, MFA codes, edu-ID cookies | Nowhere | Typed only into the edu-ID page in your browser |
| OLAT session cookie (local) | OS credential store | Windows Credential Manager, macOS Keychain or Secret Service |
| OLAT session cookie (Worker, default) | KV in your own Cloudflare account | AES-GCM-encrypted with a key generated inside your Worker and kept in the same KV namespace; never logged |
| Owner code (Worker) | Only its SHA-256 hash, in your KV; the code itself in your password manager and the extension | Handed out once by `POST /claim` |
| OLAT session cookie (Google Cloud) | Firestore in your project | Fernet-encrypted; key in Secret Manager, readable only by the service's account; never logged |
| Calendar and RSS feed tokens | Same as the session cookie | Same as the session cookie |
| Owner code, session encryption key (Google Cloud) | Secret Manager in your project, and the OpenTofu state in your own bucket | Readable only by the service's account and you |
| Course pages and files | Not stored in the cloud | Streamed through; a short in-memory cache only |
| Worker address and owner code (setup page) | This tab's session storage | Gone when you close the tab; the page sends them only to your Worker and the extension |
| Worker address and owner code (extension) | The extension's local storage on your computer | Only the extension reads it; it sends the code only to that Worker |

Nothing of this passes through anything I run: the setup page is static files on GitHub
Pages, and the browser talks to your Worker directly.

Threats considered, and how they are handled:

| Threat | Mitigation |
| --- | --- |
| Someone finds your service URL | Every request needs a token that only the owner code unlocks; wrong codes lock the sign-in page for 15 minutes |
| Someone claims your fresh Worker before you do | Whoever calls `POST /claim` first owns the Worker, and its workers.dev address is guessable. The page claims it right after the deploy; if it says the Worker is already claimed and you never saw a code, delete the Worker and deploy again. Nobody has your OLAT session at that point, since the extension pushes it only after your own claim |
| Someone gets read access to your Cloudflare KV | The generated key sits next to the ciphertext, so they could decrypt the session. Reading KV takes your Cloudflare account; that is the trade for having no secret to type. Setting `OLAT_MCP_SESSION_KEY` as a Worker secret moves the key out of KV |
| Cloudflare itself | Cloudflare runs your Worker and terminates its TLS, so it is your data processor, as Google is for Cloud Run. Its terms bind it, not me; I have no access to your account |
| Someone gets read access to your Firestore (Google Cloud) | The cookie is encrypted with a key they also need from Secret Manager |
| The session cookie leaks anyway | It only works for OLAT, expires when OLAT ends the session, and can be revoked by signing out of OLAT |
| Prompt injection in course pages, files or forum posts | The server instructions and tool descriptions mark OLAT text as untrusted; forum post bodies are quoted so one post can't pose as another; there are no write tools to abuse |
| Hostile files in a course folder | Size caps per file, per Office part, on the total size and number of slides or sheets, and on PDF pages; text is pulled out in linear time, without an XML parser |
| A web page tries to use the extension | Only the setup page may message it (its content script runs there only, and the service worker checks the sender's URL); it accepts only a plain `https://` origin as the Worker, and reads no site's cookies but lms.uzh.ch's |
| A web page calls `/session`, `/pair` or `/claim` from a browser | They answer CORS, but `/session` and `/pair` need the owner code as a bearer token and no cookie authenticates them; `/claim` works once, for the first caller |
| The setup page is changed to steal codes | It is plain JavaScript in this repository with a CSP; it could be changed only by a commit here. It never needs your OLAT session, which only the extension sends, and only to the Worker you paired |
| A signed-out cookie replaces a working session | `/session` checks every pushed session with OLAT first and answers 422 if OLAT has signed it out |
| A bug or abuse runs up costs | Cloudflare's free plan cannot bill; over its limits requests fail until the next day. On Google Cloud: one instance at most, and at 5 in your billing currency the service unlinks billing from its project (see [cost](cost.md)) |
| Course material ends up in this repository | Test fixtures are synthetic HTML; tests never contact lms.uzh.ch |
| Leaked secrets in the repository | Nothing secret is committed; CI deploys without key files |

To revoke access at any time, sign out of OLAT in your browser, or delete the stored session
(`olat-mcp logout`, delete the Worker and its KV namespace in Cloudflare, or delete the
Google Cloud project).

## Security review, December 2026

A review of `main` covered the owner-code sign-in, token handling, client registration,
session storage, the `/session` and `/keepalive` routes, downloads, untrusted OLAT content,
the OpenTofu setup and the CI supply chain.

Fixed:

| Finding | Severity | Fix |
| --- | --- | --- |
| Wrong owner codes were counted only after the 1 s delay, so many parallel guesses were all checked before the lockout began | Medium | Failures are counted before the delay; a burst of 50 now gets 10 checks |
| Anyone could register OAuth clients without limit (a Firestore write each, and memory) | Medium | At most 20 new clients per hour; more get a standard registration error |
| A small .pptx, .docx or .xlsx with unclosed tags took quadratic time and blocked every tool | Medium | Paragraphs, rows, cells and strings are split in one pass |
| A .pptx or .xlsx with thousands of compressed slides or sheets could exhaust memory | Medium | Caps of 1000 slides or sheets and 50 MB of their XML |
| A forum post could fake a heading and look like another author's post in `fetch` | Low | Post bodies are quoted, titles and authors kept to one line |
| The MCP publisher binary was downloaded in CI without a checksum, in a job with an OIDC token | Medium | Pinned SHA-256, checked before extracting |
| The state bucket kept every old state, each holding the secrets | Low | Public access prevention, and only the last 5 old versions are kept |

Checked and fine: the owner code is compared in constant time and must be at least 20
characters; codes are single use and refresh tokens rotate; sealed values carry their kind,
so a code can't be used as a token; each purpose has its own key derived with HKDF; the
consent page names the redirect host and sets a strict CSP; client ids can't address other
Firestore documents; `/keepalive` and the budget route accept only Google-signed tokens of
their own service account (the budget route also checks the audience); the OLAT client only ever talks to `https://lms.uzh.ch` and checks
every redirect; downloads can't leave the download folder; CI actions are pinned by SHA,
permissions are read-only except in the publish jobs, and no untrusted input reaches a shell.

Known and accepted:

- The deploy button copies `ts/` into a repository in your own GitHub account, and
  Cloudflare builds your Worker from that copy. It does not follow this repository, so a
  fix here reaches your Worker only when you pull it into your copy (or deploy again).
  In return, no later commit here can change your Worker without you.
- `/claim` reads KV and then writes it; KV has no atomic check-and-set and is eventually
  consistent across locations for up to about a minute. Two claims in that window can both
  get a code, and only the one written last works. The student would then see the extension
  report that the Worker refused the code; deleting the Worker and deploying again fixes it.
- Ten wrong codes lock the sign-in page for everyone, the owner included, for 15 minutes.
  Someone who knows your URL can keep you locked out, but can't get in.
- Dynamic client registration accepts any redirect address, as the MCP spec expects. The
  consent page shows where the code goes; check it before you type the owner code.
- The owner code and session key are in the OpenTofu state, in your own bucket.
- The laptop command that setup prints holds the owner code, so it lands in your shell
  history. That is your own computer; anyone who can read it could also run your sessions.
- The browser that `login --to` opens keeps a 90-day cookie that skips the owner code on
  the consent page (SameSite=Lax, HttpOnly). The two-minute ticket that sets it appears in
  the service's request log, which only the project owner can read.
- `/keepalive` checks the token's signature and account, not its audience: the uptime check
  names the service's hashed run.app URL, which the service can't know. The account is your
  project's own Monitoring service agent.
- Setup deploys one release end to end: `uvx olat-mcp setup` installs the newest PyPI
  release, which deploys that version's image by digest and that version's tagged OpenTofu
  configuration, and prints commands pinned to it. Releases only publish after every CI check
  passes. The Docker base images are pinned by digest and OpenTofu
  providers by hash in `infra/.terraform.lock.hcl`; Dependabot keeps both current.

## UZH rules

This is how I read the rules that apply at UZH. It is my reading, not legal advice and not a
statement from UZH.

| Rule | What it says | How olat-mcp handles it |
| --- | --- | --- |
| [REIM](https://zi.uzh.ch/dam/jcr:3a941333-9e3b-4b63-972d-aec488f79d6c/REIM_2024-11-05.pdf) § 20 (1) | Passwords and other means of authentication, including tokens and keys, must not be passed on; passwords are stored encrypted | Your OLAT session cookie and feed tokens stay in your own Cloudflare (or Google Cloud) account, encrypted. Nobody else runs your instance or holds your session |
| REIM § 20 (2) | Keep passwords confidential, don't reuse them | The tool never sees your edu-ID password |
| REIM § 11 (5) | Confidential UZH information only in UZH-approved applications | Course material is not stored in the cloud; it streams through |
| REIM § 24, § 17 | Disrupting servers is misuse; central IT can block accounts | One request at a time, at least 0.5 s apart, only when you ask; no crawling |
| [edu-ID terms](https://eduid.ch/tou) § 5.3 | Username, password and other factors must not be passed on or made accessible to third parties | You sign in with edu-ID in your own browser. Only the lms.uzh.ch session is handed to your instance; edu-ID cookies are never stored |
| edu-ID terms § 5.4 | You are responsible for everything done with your account | You deploy and own your instance |
| [OLAT rules of use](https://zi.uzh.ch/en/support/e-learning-and-examination/regulations/terms-olat-exams.html) | Study and teaching use only; respect copyright and data protection | For your own studies only. Course content is never shared between users |

What this means for the design:

1. One instance per student, as a Worker in your own Cloudflare account (or on Cloud Run in
   your own Google Cloud project). There is no shared service.
2. Sign-in happens only in your browser. There is no automatic re-login on the server: when
   the OLAT session ends, you sign in again and hand over the new session.
3. The session cookie is encrypted in your own KV or Firestore and is never logged.
4. The MCP endpoint needs authentication bound to you. Don't share its URL or token.
5. Read-only. Keep-alive is one light request at an interval well under OLAT's idle timeout.
6. No course files or pages are stored at rest in the cloud.
7. To revoke, delete the stored session or sign out of OLAT.
8. On Google Cloud the region is europe-west6 (Zurich). A Worker runs in whichever
   Cloudflare location is near the request, so the session can be used from outside
   Switzerland; KV keeps it encrypted.

The remaining risk is that UZH reads "passing on" to include keeping a token with a cloud
provider at all. In that case the local setup, which runs only on your computer, uses the same code.
