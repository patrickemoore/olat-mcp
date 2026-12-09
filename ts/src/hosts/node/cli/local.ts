/**
 * Where the local commands keep the OLAT session: files in the user's config directory.
 *
 * Node has no keychain API without native modules, so the session is sealed (AES-GCM) in
 * ``session.json`` with a key generated on first use and kept in ``key.json`` beside it.
 * Both files are readable only by their owner (mode 0600, folder 0700). The key in its own
 * file keeps a copied or synced session file useless on its own; anyone who can read both
 * files as this user can use the session, as with any login kept on disk.
 *
 * Folders: $XDG_CONFIG_HOME/olat-mcp (default ~/.config/olat-mcp) on Linux,
 * ~/Library/Application Support/olat-mcp on macOS and %APPDATA%\olat-mcp on Windows.
 */
import { join } from "node:path";
import { deriveKeys, masterSecret } from "../../../crypto/keys.ts";
import { SeenStore } from "../../../storage/seen.ts";
import { SessionStore } from "../../../storage/session.ts";
import type { CliDeps } from "./deps.ts";
import { FileStore } from "./file-store.ts";

export interface LocalStores {
  /** The folder holding both files. */
  folder: string;
  session: SessionStore;
  seen: SeenStore;
}

/** olat-mcp's folder in the user's config directory. */
export function configDir(deps: Pick<CliDeps, "env" | "platform" | "home">): string {
  const { env, platform, home } = deps;
  if (platform === "win32") {
    return join(env.APPDATA || join(home, "AppData", "Roaming"), "olat-mcp");
  }
  if (platform === "darwin") {
    return join(home, "Library", "Application Support", "olat-mcp");
  }
  return join(env.XDG_CONFIG_HOME || join(home, ".config"), "olat-mcp");
}

/** The stores of this computer's session and first-seen dates. */
export async function localStores(
  deps: Pick<CliDeps, "env" | "platform" | "home">,
): Promise<LocalStores> {
  const folder = configDir(deps);
  const state = new FileStore(join(folder, "session.json"));
  const secret = await masterSecret(undefined, new FileStore(join(folder, "key.json")));
  const keys = await deriveKeys(secret);
  return { folder, session: new SessionStore(state, keys.session), seen: new SeenStore(state) };
}
