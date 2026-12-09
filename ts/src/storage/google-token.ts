import type { TokenProvider } from "./firestore.ts";

/** Where Cloud Run hands out access tokens of the service's own account. */
export const METADATA_TOKEN_URL =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";

/** Tokens from the metadata server, cached until a minute before they expire. */
export function metadataToken(
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
): TokenProvider {
  let cached: { token: string; until: number } | null = null;
  return async () => {
    if (cached !== null && cached.until > now()) {
      return cached.token;
    }
    const response = await fetcher(METADATA_TOKEN_URL, {
      headers: { "Metadata-Flavor": "Google" },
    });
    if (!response.ok) {
      throw new Error(`the metadata server answered HTTP ${response.status}`);
    }
    const body = (await response.json()) as { access_token: string; expires_in: number };
    cached = { token: body.access_token, until: now() + (body.expires_in - 60) * 1000 };
    return body.access_token;
  };
}
