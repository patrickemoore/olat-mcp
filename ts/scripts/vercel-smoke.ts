/**
 * Runs the bundles that scripts/vercel-build.ts wrote against an in-memory stand-in for the
 * Upstash REST API and checks that a fresh deployment can be claimed and asks for OAuth.
 */
import assert from "node:assert/strict";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";

const FUNCTIONS = resolve(".vercel/output/functions");

function fakeRedis(db: Map<string, string>): RequestListener {
  return async (req, res) => {
    let body = "";
    for await (const chunk of req) {
      body += chunk;
    }
    const [command, key = "", value = ""] = JSON.parse(body) as string[];
    if (command === "SET") {
      db.set(key, value);
    } else if (command === "DEL") {
      db.delete(key);
    }
    res.end(JSON.stringify({ result: command === "GET" ? (db.get(key) ?? null) : "OK" }));
  };
}

async function listen(handler: RequestListener): Promise<[Server, string]> {
  const server = createServer(handler);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return [server, `http://127.0.0.1:${(server.address() as AddressInfo).port}`];
}

async function load(name: string): Promise<RequestListener> {
  const module = (await import(`${FUNCTIONS}/${name}.func/index.mjs`)) as {
    default: RequestListener;
  };
  return module.default;
}

const db = new Map<string, string>();
const [redis, redisUrl] = await listen(fakeRedis(db));
process.env.KV_REST_API_URL = redisUrl;
process.env.KV_REST_API_TOKEN = "smoke";
process.env.VERCEL_PROJECT_PRODUCTION_URL = "olat-mcp-smoke.vercel.app";
const [app, url] = await listen(await load("index"));
const [keep, keepUrl] = await listen(await load("keepalive"));
try {
  const claim = await fetch(`${url}/claim`, { method: "POST" });
  assert.equal(claim.status, 201);
  const { mcp_url } = (await claim.json()) as { mcp_url: string };
  assert.equal(mcp_url, "https://olat-mcp-smoke.vercel.app/mcp");
  assert.equal((await fetch(`${url}/mcp`, { method: "POST" })).status, 401);
  assert.ok(db.has("owner:hash"), "the owner code's hash is stored in Redis");
  assert.equal((await fetch(keepUrl, { method: "POST" })).status, 503, "no session yet");
  process.stdout.write("Vercel bundles OK\n");
} finally {
  for (const server of [redis, app, keep]) {
    server.close();
  }
}
