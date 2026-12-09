/** Google sign-in in the browser with Google Identity Services; no server of ours sees it. */

import { GOOGLE_CLIENT_ID, SCOPE } from "../config.js";

const LIBRARY = "https://accounts.google.com/gsi/client";

/** @returns {Promise<any>} the ``google.accounts.oauth2`` namespace */
function loadLibrary() {
  // @ts-expect-error - set by the Google Identity Services script
  const ready = globalThis.google?.accounts?.oauth2;
  if (ready) {
    return Promise.resolve(ready);
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = LIBRARY;
    // @ts-expect-error - set by the script once it has loaded
    script.onload = () => resolve(globalThis.google.accounts.oauth2);
    script.onerror = () =>
      reject(new Error("Could not load Google sign-in. Check your connection."));
    document.head.append(script);
  });
}

/**
 * Ask Google for an access token for the Cloud APIs; resolves once the student consents.
 * @returns {Promise<string>}
 */
export async function signIn() {
  const oauth2 = await loadLibrary();
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      /** @param {{ access_token?: string, error?: string }} reply */
      callback: (reply) =>
        reply.access_token ? resolve(reply.access_token) : reject(new Error(reply.error)),
      error_callback: () => reject(new Error("Google sign-in was closed before it finished.")),
    });
    client.requestAccessToken();
  });
}
