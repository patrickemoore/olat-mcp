/** Turns node:http requests into Web Requests and Web Responses back into node:http answers. */
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";

/** The Web Request for ``req``, addressed under ``baseUrl`` (the instance's public URL). */
export async function toRequest(req: IncomingMessage, baseUrl: string): Promise<Request> {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    for (const item of Array.isArray(value) ? value : [value ?? ""]) {
      headers.append(name, item);
    }
  }
  const method = req.method ?? "GET";
  const url = new URL(req.url ?? "/", baseUrl);
  if (method === "GET" || method === "HEAD") {
    return new Request(url, { method, headers });
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  return new Request(url, { method, headers, body: Buffer.concat(chunks) });
}

/** Write ``response`` to ``res``, streaming the body. */
export async function send(response: Response, res: ServerResponse): Promise<void> {
  const headers: Record<string, string | string[]> = {};
  response.headers.forEach((value, name) => {
    headers[name] = value;
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) {
    headers["set-cookie"] = cookies;
  }
  res.writeHead(response.status, headers);
  if (response.body === null) {
    res.end();
    return;
  }
  const body = Readable.fromWeb(response.body as import("node:stream/web").ReadableStream);
  await new Promise<void>((resolve, reject) => {
    body.pipe(res).on("finish", resolve).on("error", reject);
  });
}
