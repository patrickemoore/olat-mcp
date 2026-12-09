/** Google's OIDC signing keys, fetched as a JWKS and cached for an hour. */

export const GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs";
const CACHE_MS = 60 * 60 * 1000;

/** Returns the public key with id ``kid``, or null if there is none. */
export type KeySource = (kid: string) => Promise<CryptoKey | null>;

interface Jwk extends JsonWebKey {
  kid?: string;
}

/** Keys from ``url`` (Google's by default). */
export function jwksKeys(
  url = GOOGLE_CERTS,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
): KeySource {
  let cached: { keys: Map<string, CryptoKey>; until: number } | null = null;
  return async (kid) => {
    if (cached === null || cached.until <= now() || !cached.keys.has(kid)) {
      cached = { keys: await fetchKeys(url, fetcher), until: now() + CACHE_MS };
    }
    return cached.keys.get(kid) ?? null;
  };
}

async function fetchKeys(url: string, fetcher: typeof fetch): Promise<Map<string, CryptoKey>> {
  const response = await fetcher(url);
  if (!response.ok) {
    throw new Error(`fetching signing keys answered HTTP ${response.status}`);
  }
  const { keys } = (await response.json()) as { keys: Jwk[] };
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const entries = await Promise.all(
    keys.map(async (jwk) => {
      const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
      return [jwk.kid ?? "", key] as const;
    }),
  );
  return new Map(entries);
}
