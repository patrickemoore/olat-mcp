/** Starting other programs: the default browser and gcloud. */
import { execFile, spawn } from "node:child_process";

/** The program and arguments that open ``url`` in the default browser on ``platform``. */
export function openerFor(url: string, platform: NodeJS.Platform): [string, string[]] {
  if (platform === "darwin") {
    return ["open", [url]];
  }
  if (platform === "win32") {
    // Unlike `start`, this passes the URL on without a shell, so `&` in it is safe.
    return ["rundll32", ["url.dll,FileProtocolHandler", url]];
  }
  return ["xdg-open", [url]];
}

/** Open ``url`` in the default browser; false if the opener could not be started. */
export function openUrl(url: string, platform: NodeJS.Platform): Promise<boolean> {
  const [command, args] = openerFor(url, platform);
  return new Promise((resolve) => {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("spawn", () => {
      child.unref();
      resolve(true);
    });
  });
}

/** Run ``command`` without a shell; its trimmed output, or null if it failed or said nothing. */
export function runCommand(command: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(command, args, { timeout: 60_000 }, (error, stdout) => {
      resolve(error === null && stdout.trim() !== "" ? stdout.trim() : null);
    });
  });
}
