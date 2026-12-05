import http from "node:http";
import { afterAll, describe, expect, it, vi } from "vitest";

// Starting the API the way Vercel does. Vercel's Node runtime (@vercel/node, serverless-handler.mts) swaps
// http.Server.prototype.listen for a stand-in that only keeps the server and never reports "listening",
// then awaits import() of the entry file and starts the server it kept on a port of its own. If loading
// the file waits for listen, it never finishes, and every request fails after 60 s with nothing logged.

let captured: http.Server | null = null;

afterAll(async () => {
  vi.unstubAllEnvs();
  if (captured?.listening) await new Promise((resolve) => captured?.close(resolve));
});

describe("server.ts on Vercel", () => {
  it("finishes loading while listen is held by Vercel, and serves through the server it hands over", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("LOG_LEVEL", "silent");
    vi.stubEnv("INLINE_WORKER", "false");
    // Nothing connects while the API starts, so neither of these is ever used.
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@db.invalid:6543/postgres");
    vi.stubEnv("DATABASE_CA_CERT", "-----BEGIN CERTIFICATE-----\nnot-used\n-----END CERTIFICATE-----");
    vi.stubEnv("BETTER_AUTH_URL", "https://canon.example");
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret-0123");

    const originalListen = http.Server.prototype.listen;
    http.Server.prototype.listen = function (this: http.Server) {
      // eslint-disable-next-line @typescript-eslint/no-this-alias -- keeps the server Fastify started, to check it later
      captured = this;
      return this;
    } as typeof originalListen;
    try {
      const loaded = await Promise.race([
        import("./server").then(() => "loaded"),
        new Promise((resolve) => setTimeout(resolve, 10_000, "still loading")),
      ]);
      expect(loaded).toBe("loaded");
      // Fastify calls listen once it's ready, just after the file has loaded; Vercel waits up to a second for it.
      for (let i = 0; i < 100 && !captured; i++) await new Promise((resolve) => setTimeout(resolve, 10));
    } finally {
      http.Server.prototype.listen = originalListen;
    }

    const server = captured as http.Server | null;
    expect(server).not.toBeNull();
    if (!server) return;
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as { port: number };
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  }, 20_000);
});
