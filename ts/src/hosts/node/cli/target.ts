/** Where ``login`` saves the session and ``logout`` deletes it: this computer or an instance. */

import type { SessionState } from "../../../client/session.ts";
import { sessionToJson } from "../../../client/session-json.ts";
import type { CliDeps } from "./deps.ts";
import { localStores } from "./local.ts";
import { ownerCode, PROMPT } from "./owner-lookup.ts";
import { RemoteSessionStore, serviceUrl, WrongOwnerCodeError } from "./remote.ts";

export const ATTEMPTS = 3;

export interface Target {
  /** Where the session goes, for messages. */
  where: string;
  save(state: SessionState): Promise<void>;
  clear(): Promise<void>;
  /** The instance, when the session goes to one. */
  remote?: RemoteSessionStore;
}

/** The target for instance URL ``to``, or this computer when it is undefined. */
export async function openTarget(to: string | undefined, deps: CliDeps): Promise<Target> {
  if (to === undefined) {
    const local = await localStores(deps);
    return {
      where: local.folder,
      save: ({ cookies, windowId, signedInAt }) =>
        local.session.save({ cookies, window_id: windowId, signed_in_at: signedInAt }),
      clear: () => local.session.clear(),
    };
  }
  const url = serviceUrl(to);
  const remote = new RemoteSessionStore(url, await ownerCode(to, deps), deps.fetch);
  return {
    where: `your instance at ${url}`,
    save: (state) => remote.save(sessionToJson(state)),
    clear: () => remote.clear(),
    remote,
  };
}

/** Run ``use``; if the owner code is wrong, ask for it again, up to three tries in all. */
export async function withRetries(target: Target, use: () => Promise<void>, deps: CliDeps) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await use();
    } catch (error) {
      const remote = target.remote;
      if (!(error instanceof WrongOwnerCodeError) || remote === undefined || attempt >= ATTEMPTS) {
        throw error;
      }
      deps.stderr("That owner code is wrong. Enter it again.\n");
      remote.ownerCode = await deps.ask(PROMPT);
    }
  }
}
