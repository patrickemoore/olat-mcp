/** A :class:`Store` in one JSON file that only its owner can read, for local runs. */
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Store } from "../../../storage/store.ts";

type Entries = Record<string, string>;

/**
 * Keeps every key in the JSON file at ``path``, created with mode 0600 in a 0700 folder.
 *
 * Values are kept until deleted: the local commands store nothing that expires. Writes go
 * to a temporary file first and are renamed into place, so a crash never leaves half a file.
 */
export class FileStore implements Store {
  readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  async get(key: string): Promise<string | null> {
    return (await this.read())[key] ?? null;
  }

  async put(key: string, value: string): Promise<void> {
    await this.write({ ...(await this.read()), [key]: value });
  }

  async delete(key: string): Promise<void> {
    const { [key]: _gone, ...rest } = await this.read();
    await this.write(rest);
  }

  private async read(): Promise<Entries> {
    let text: string;
    try {
      text = await readFile(this.path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return {};
      }
      throw error;
    }
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      throw new Error(`${this.path} is not an olat-mcp state file`);
    }
    return data as Entries;
  }

  private async write(entries: Entries): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
    const temporary = `${this.path}.tmp`;
    await writeFile(temporary, JSON.stringify(entries), { mode: 0o600 });
    await chmod(temporary, 0o600);
    await rename(temporary, this.path);
  }
}
