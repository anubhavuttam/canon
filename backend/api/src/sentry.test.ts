import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applySchema, openDatabase, type Database } from "@canon/db";
import { buildApp, type App } from "./app";
import { initSentry } from "./sentry";

// Criterion 15 (API part): a server error reaches Sentry, scrubbed. A local HTTP server stands in for
// Sentry's ingest, so nothing leaves this machine.

let ingest: http.Server;
const envelopes: string[] = [];
let database: Database;
let app: App;

beforeAll(async () => {
  ingest = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => {
      // Only error events. The SDK may also send session updates or client reports (on CI it finds a release in GITHUB_SHA).
      if (body.includes('"type":"event"')) envelopes.push(body);
      res.writeHead(200, { "content-type": "application/json" }).end("{}");
    });
  });
  await new Promise<void>((resolve) => ingest.listen(0, "127.0.0.1", resolve));
  const { port } = ingest.address() as AddressInfo;

  const onServerError = initSentry(`http://publickey@127.0.0.1:${port}/1`);
  database = await openDatabase({ inMemory: true });
  await applySchema(database);
  app = await buildApp(database.db, { logger: false, onServerError });
  app.get("/test/boom", async () => {
    throw new Error("Couldn't save the review for mara@example.com");
  });
  app.get("/test/bad", async () => {
    throw Object.assign(new Error("Bad input"), { statusCode: 400 });
  });
});

afterAll(async () => {
  await app.close();
  await database.close();
  await new Promise((resolve) => ingest.close(resolve));
});

describe("error reporting", () => {
  it("is off without a DSN", () => {
    expect(initSentry("")).toBeUndefined();
  });

  it("sends a 5xx to Sentry before answering, without the email in it", async () => {
    const res = await app.inject({ method: "GET", url: "/test/boom", headers: { cookie: "better-auth.session_token=secret" } });
    expect(res.statusCode).toBe(500);
    expect(envelopes).toHaveLength(1);
    const sent = envelopes[0]!;
    expect(sent).toContain("Couldn't save the review for [email]");
    expect(sent).toContain("/test/boom");
    expect(sent).not.toContain("mara@example.com");
    expect(sent).not.toContain("secret");
  });

  it("doesn't report 4xx answers", async () => {
    const res = await app.inject({ method: "GET", url: "/test/bad" });
    expect(res.statusCode).toBe(400);
    expect(envelopes).toHaveLength(1);
  });
});
