import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { redact, stableStringify } from "./normalize.js";
import { captureHttp } from "./http.js";

describe("redact", () => {
  it("removes a nested dot-path and leaves others intact", () => {
    const input = { data: { token: "secret", value: 42 }, ok: true };
    const out = redact(input, ["data.token"]) as {
      data: { token?: string; value: number };
      ok: boolean;
    };
    expect(out.data.token).toBeUndefined();
    expect(out.data.value).toBe(42);
    expect(out.ok).toBe(true);
    // original is not mutated
    expect((input.data as { token?: string }).token).toBe("secret");
  });

  it("is a no-op for missing paths", () => {
    const input = { a: 1 };
    const out = redact(input, ["x.y.z"]) as { a: number };
    expect(out.a).toBe(1);
  });
});

describe("stableStringify", () => {
  it("produces identical output regardless of key order", () => {
    const a = { x: 1, y: { b: 2, a: 1 } };
    const b = { y: { a: 1, b: 2 }, x: 1 };
    expect(stableStringify(a)).toBe(stableStringify(b));
  });

  it("differs when values differ", () => {
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: 2 }));
  });
});

describe("captureHttp", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === "/health") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "ok", token: "abc123" }));
        return;
      }
      if (req.method === "POST" && req.url === "/echo") {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(body || "{}");
        });
        return;
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not found" }));
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("captures GET responses and redacts volatile fields", async () => {
    const snaps = await captureHttp(
      { baseUrl, requests: [{ method: "GET", path: "/health" }] },
      ["token"],
    );
    expect(snaps).toHaveLength(1);
    const snap = snaps[0];
    expect(snap.error).toBeUndefined();
    const value = snap.value as {
      status: number;
      body: { status: string; token?: string };
    };
    expect(value.status).toBe(200);
    expect(value.body.status).toBe("ok");
    expect(value.body.token).toBeUndefined(); // redacted
  });

  it("captures POST responses with a body", async () => {
    const snaps = await captureHttp(
      {
        baseUrl,
        requests: [{ method: "POST", path: "/echo", body: { name: "vibe" } }],
      },
      [],
    );
    expect(snaps).toHaveLength(1);
    const value = snaps[0].value as { status: number; body: { name: string } };
    expect(value.status).toBe(200);
    expect(value.body.name).toBe("vibe");
  });
});
