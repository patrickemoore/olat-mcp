/**
 * Builds the Vercel deployment in the Build Output API layout (.vercel/output): one function
 * for every route, one private function for the keep-alive schedule. Vercel runs this as the
 * project's build command; `node scripts/vercel-build.ts` runs it locally.
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const OUT = ".vercel/output";
/** Frankfurt, the region nearest to lms.uzh.ch. */
const REGION = "fra1";
/** OLAT ends idle sessions after a couple of hours; Hobby schedules run at most every 15 min. */
const KEEP_ALIVE = "*/15 * * * *";

const FUNCTIONS = {
  index: { entry: "src/hosts/vercel/entry.ts", triggers: [] },
  keepalive: {
    entry: "src/hosts/vercel/keepalive-entry.ts",
    triggers: [{ type: "schedule/v1beta" }],
  },
};

const CONFIG = {
  version: 3,
  routes: [{ src: "/(.*)", dest: "/index" }],
  schedules: { "olat-keep-alive": { schedule: KEEP_ALIVE, function: "keepalive" } },
};

async function bundle(name: string, entry: string, triggers: object[]): Promise<void> {
  const dir = `${OUT}/functions/${name}.func`;
  await build({
    entryPoints: [entry],
    outfile: `${dir}/index.mjs`,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    minify: true,
    banner: {
      js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);",
    },
    logLevel: "warning",
  });
  const config = { runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs" };
  const extra = triggers.length > 0 ? { experimentalTriggers: triggers } : {};
  const vc = { ...config, shouldAddHelpers: false, regions: [REGION], ...extra };
  await writeFile(`${dir}/.vc-config.json`, JSON.stringify(vc, null, 2));
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const [name, { entry, triggers }] of Object.entries(FUNCTIONS)) {
  await bundle(name, entry, triggers);
}
await writeFile(`${OUT}/config.json`, JSON.stringify(CONFIG, null, 2));
