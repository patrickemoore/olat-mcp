/** Configuration of the Node server (Cloud Run), from environment variables. */

export interface NodeSettings {
  baseUrl: string;
  ownerCode: string;
  sessionKey: string;
  /** The uptime check's account; /keepalive is served only when it is set. */
  keepaliveServiceAccount: string | undefined;
  /** The account the budget's Pub/Sub push signs as; /budget is served only when it is set. */
  budgetServiceAccount: string | undefined;
  /** Keep state in this project's Firestore; in memory when unset (local runs). */
  googleCloudProject: string | undefined;
  /** host:port of a Firestore emulator to use instead of Google's, as Google's clients do. */
  firestoreEmulatorHost: string | undefined;
  port: number;
}

const REQUIRED = ["OLAT_MCP_BASE_URL", "OLAT_MCP_OWNER_CODE", "OLAT_MCP_SESSION_KEY"];
type Env = Record<string, string | undefined>;

/** Read the settings; throws naming every required variable that is missing. */
export function settingsFromEnv(env: Env): NodeSettings {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`missing environment variables: ${missing.join(", ")}`);
  }
  return {
    baseUrl: String(env.OLAT_MCP_BASE_URL).replace(/\/+$/, ""),
    ownerCode: String(env.OLAT_MCP_OWNER_CODE),
    sessionKey: String(env.OLAT_MCP_SESSION_KEY),
    keepaliveServiceAccount: env.OLAT_MCP_KEEPALIVE_SERVICE_ACCOUNT || undefined,
    budgetServiceAccount: env.OLAT_MCP_BUDGET_SERVICE_ACCOUNT || undefined,
    googleCloudProject: env.GOOGLE_CLOUD_PROJECT || undefined,
    firestoreEmulatorHost: env.FIRESTORE_EMULATOR_HOST || undefined,
    port: Number(env.PORT || "8080"),
  };
}
