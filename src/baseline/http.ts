import type { HttpBaselineConfig, HttpRequestSpec } from "../config.js";
import type { Snapshot } from "./types.js";
import { redact } from "./normalize.js";

const FETCH_TIMEOUT_MS = 10_000;

export async function captureHttp(
  http: HttpBaselineConfig,
  ignore: string[],
): Promise<Snapshot[]> {
  const snapshots: Snapshot[] = [];

  for (const request of http.requests) {
    const snapshot = await captureOneRequest(http.baseUrl, request, ignore);
    snapshots.push(snapshot);
  }

  return snapshots;
}

async function captureOneRequest(
  baseUrl: string,
  request: HttpRequestSpec,
  ignore: string[],
): Promise<Snapshot> {
  const method = request.method ?? "GET";
  const url = new URL(request.path, baseUrl).toString();
  const id = request.id ?? `${method} ${request.path}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const init: RequestInit = {
      method,
      signal: controller.signal,
    };

    if (request.headers) {
      init.headers = request.headers;
    }

    if (request.body !== undefined) {
      init.body = JSON.stringify(request.body);
      if (!request.headers || !("content-type" in request.headers)) {
        init.headers = {
          ...(request.headers ?? {}),
          "content-type": "application/json",
        };
      }
    }

    const response = await fetch(url, init);
    clearTimeout(timeout);

    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");

    let body: unknown;
    const text = await response.text();
    if (isJson) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = text;
      }
    } else {
      body = text;
    }

    const value = {
      status: response.status,
      headers: {
        "content-type": contentType || undefined,
      },
      body: redact(body, ignore),
    };

    return {
      id,
      kind: "http",
      key: { method, path: request.path },
      value,
    };
  } catch (err) {
    clearTimeout(timeout);
    const message = err instanceof Error ? err.message : String(err);
    return {
      id,
      kind: "http",
      key: { method, path: request.path },
      value: null,
      error: message,
    };
  }
}
