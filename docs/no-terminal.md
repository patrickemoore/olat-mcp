# Setup without a terminal

The command-line setup asks a student to use Cloud Shell, install uv and run a command on
their own computer. That is fine for developers and a wall for everyone else. Two pieces
replace it for the cloud setup; the CLI stays for anyone who prefers it.

- **The setup page** (`web/setup/`, served by GitHub Pages at
  [patrickemoore.github.io/olat-mcp](https://patrickemoore.github.io/olat-mcp/)). A static
  page: no server of ours sees anything.
- **The browser extension** (`web/extension/`, Chrome and Edge, Manifest V3). It signs the
  instance in to OLAT whenever the student signs in to lms.uzh.ch.

## How the page deploys

The student signs in with Google in the page (Google Identity Services, token model, scope
`cloud-platform`). The page then calls Google's REST APIs from the browser, which all allow
cross-origin calls:

1. Finds the newest project whose id starts with `olat-mcp-`, or creates one.
2. Links billing: the only open billing account without asking, a choice if there are
   several, or a link to create one (a card can only be entered in Google's console).
3. Turns on the APIs OpenTofu and Cloud Build need, and creates the versioned state bucket.
4. Creates `olat-mcp-setup`, a service account that may only write build logs.
5. Starts one Cloud Build job that downloads the newest release's `infra/` folder and a
   checksum-verified OpenTofu, and runs `tofu apply` with the student's token, exactly like
   `olat-mcp setup` does. Page and CLI share the configuration and the state bucket, so
   either can update an instance the other made.
6. Reads the owner code from Secret Manager and shows **Add to Claude**, which calls
   `POST /pair` and opens Claude's connector dialog with the browser already remembered.

Running OpenTofu in Cloud Build, instead of re-creating each resource with API calls in
JavaScript, keeps one definition of the infrastructure. The cost is one build of about three
minutes, inside Cloud Build's free minutes.

## How the extension connects

The setup page hands the extension the instance's address and owner code through
`chrome.runtime.sendMessage`; the manifest's `externally_connectable` lets only the setup
page do that. The extension then:

- reads the cookies of `lms.uzh.ch`, and only those (its only host permission), and posts
  them to the instance's `POST /session` with the owner code;
- does so again whenever a signed-in OLAT page finishes loading, at most every ten minutes,
  so signing in to OLAT as usual is all a student ever does after OLAT logs them out;
- on a click on its button, connects, or opens lms.uzh.ch or the setup page if needed.

The instance checks every pushed session with OLAT before saving it (422 otherwise), so a
signed-out cookie never replaces a working one. `/session` and `/pair` answer CORS
preflights from any origin: they authenticate only with the owner code as a bearer token,
never with cookies, so a page without the code gets the same 401 as anyone else.

The extension never sees the edu-ID password or edu-ID cookies, and has no permission for
any other site. The session it sends is the one in the student's own browser, so clicking
"Log out" in OLAT also ends the instance's session; closing the tab does not.

## Clicks, before and after

Counted for a student who already has a Google account with billing and is signed in to
Google, from nothing to "Claude can read OLAT". edu-ID typing is the same in both.

| Step | Command line | Page and extension |
| --- | --- | --- |
| Get started | Open Cloud Shell, Authorize, paste and run a command (4) | Open the page (1) |
| Extension | - | Add to Chrome, confirm, reload the page (3) |
| Google | - | Sign in, pick the account, Allow (3) |
| Own computer | Open a terminal, install uv, copy and run the printed command (6+) | - |
| Claude | Add, Connect (2) | Add to Claude, Add, Connect (3) |
| **Total** | **12+ actions, two terminals** | **10 clicks, no terminal, nothing typed** |
| After OLAT logs you out | Open a terminal, run the command again, sign in (3+) | Sign in to lms.uzh.ch (0 extra) |

Until Google verifies the app (below), its sign-in adds two clicks on the "Google hasn't
verified this app" screen.

## Google OAuth verification

`cloud-platform` is a *sensitive* scope (not *restricted*), so verification is free and
needs no security assessment. Until it is verified, Google shows the unverified-app screen
and caps the app at 100 users in total. Verification needs:

- an OAuth consent screen in production with the app name, a support email, the homepage
  (the setup page) and the privacy policy ([privacy.html](../web/setup/privacy.html), on
  the same domain);
- `patrickemoore.github.io` verified in Google Search Console by a project owner;
- an unlisted YouTube video showing the consent flow and what the scope is used for, and a
  sentence per scope on why a narrower one will not do (no narrower scope covers Cloud Run,
  Firestore, Secret Manager, Cloud Build and billing budgets together);
- up to about ten days of review.

The OAuth client is a Web application with `https://patrickemoore.github.io` as its only
JavaScript origin; its id goes in `web/setup/js/config.js`. It is not a secret. Calls made
with a student's token count against the client project's quota, so that project has the
APIs the page calls turned on.

## Tests

`web/` has its own checks in CI: Biome (lint and format, functions of at most 20 lines),
TypeScript in `checkJs` strict mode, and `node --test` with 90% line, branch and function
coverage. `tests/web/` then drives both pieces in a real headless Chromium with Playwright:
the whole setup page against faked Google and GitHub APIs, the Add to Claude hand-off, and
the extension loaded unpacked, paired by the page, posting only the lms.uzh.ch cookie and
reconnecting by itself after an OLAT sign-in.
