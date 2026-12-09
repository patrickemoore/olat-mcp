#!/usr/bin/env node
/** Entry point of ``olat-mcp`` on Node: ``node src/hosts/node/cli/bin.ts <command>``. */
import { nodeDeps } from "./deps.ts";
import { run } from "./main.ts";

process.exitCode = await run(process.argv.slice(2), nodeDeps());
