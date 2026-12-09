/** The Google Cloud parts of the Node host: its store and the routes Google calls. */
import { olatSession } from "../../server/app.ts";
import { FirestoreStore } from "../../storage/firestore.ts";
import { metadataToken } from "../../storage/google-token.ts";
import { MemoryStore } from "../../storage/memory.ts";
import type { Store } from "../../storage/store.ts";
import { budgetRoute } from "../google/budget.ts";
import { refusal } from "../google/caller.ts";
import type { KeySource } from "../google/jwks.ts";
import type { App, Extra } from "../routes.ts";
import type { NodeSettings } from "./settings.ts";

/** POST /keepalive: 204 once OLAT was touched, 503 when the session is gone. */
export function keepAliveRoute(account: string | undefined, keys: KeySource): Extra {
  return async (request: Request, app: App) => {
    const path = new URL(request.url).pathname;
    if (account === undefined || path !== "/keepalive" || request.method !== "POST") {
      return null;
    }
    const refused = await refusal(request, { email: account }, keys);
    if (refused !== null) {
      return refused;
    }
    const alive = await olatSession(app.deps).keepAlive();
    return new Response(null, { status: alive ? 204 : 503 });
  };
}

/** POST /budget when the budget's account and the project are both known. */
export function budgetFor(
  settings: NodeSettings,
  keys: KeySource,
  log: (line: string) => void,
): Extra | null {
  const { budgetServiceAccount: account, googleCloudProject: project, baseUrl } = settings;
  if (account === undefined || project === undefined) {
    return null;
  }
  return budgetRoute({ baseUrl, account, project, keys, token: metadataToken(), log });
}

/**
 * The store for ``settings``: Firestore on Cloud Run, memory otherwise. Like Google's own
 * clients, FIRESTORE_EMULATOR_HOST points it at an emulator, which takes the token "owner".
 */
export function storeFor(settings: NodeSettings): Store {
  const { googleCloudProject: project, firestoreEmulatorHost: emulator } = settings;
  if (project === undefined) {
    return new MemoryStore();
  }
  return emulator === undefined
    ? new FirestoreStore({ project, token: metadataToken() })
    : new FirestoreStore({ project, token: async () => "owner", api: `http://${emulator}/v1` });
}
