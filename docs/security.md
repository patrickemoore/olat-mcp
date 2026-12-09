# Security and UZH rules

## What is stored where

What is stored, where, and who can read it:

| Data | Where | Protection |
| --- | --- | --- |
| edu-ID password, MFA codes, edu-ID cookies | Nowhere | Typed only into the edu-ID page in your browser |
| OLAT session cookie (local) | OS credential store | Windows Credential Manager, macOS Keychain or Secret Service |
| OLAT session cookie (cloud) | Firestore in your project | Fernet-encrypted; key in Secret Manager, readable only by the service's account; never logged |
| Calendar and RSS feed tokens | Same as the session cookie | Same as the session cookie |
| Owner code, session encryption key | Secret Manager in your project, and the OpenTofu state in your own bucket | Readable only by the service's account and you |
| Course pages and files | Not stored in the cloud | Streamed through; a short in-memory cache only |

Threats considered, and how they are handled:

| Threat | Mitigation |
| --- | --- |
| Someone finds your service URL | Every request needs a token that only the owner code unlocks; wrong codes lock the sign-in page for 15 minutes |
| Someone gets read access to your Firestore | The cookie is encrypted with a key they also need from Secret Manager |
| The session cookie leaks anyway | It only works for OLAT, expires when OLAT ends the session, and can be revoked by signing out of OLAT |
| Prompt injection in course pages, files or forum posts | Tool output is marked as untrusted content; there are no write tools to abuse |
| A bug or abuse runs up costs | Maximum of one instance; at 5 in your billing currency the service unlinks billing from its project (see [cost](cost.md)) |
| Course material ends up in this repository | Test fixtures are synthetic HTML; tests never contact lms.uzh.ch |
| Leaked secrets in the repository | Nothing secret is committed; CI deploys without key files |

To revoke access at any time, sign out of OLAT in your browser, or delete the stored session
(`olat-mcp logout`, or delete the Google Cloud project for the cloud setup).

## UZH rules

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
provider at all. In that case the local setup, which runs only on your computer, uses the same code.
