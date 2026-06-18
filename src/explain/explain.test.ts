import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { CodeGraph } from "../graph/types.js";
import { explainGraph, llmConfigFromEnv } from "./explain.js";

async function makeTempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "vibeproof-explain-test-"));
}

describe("explainGraph", () => {
  let tmp: string;

  beforeEach(async () => {
    tmp = await makeTempDir();
  });

  afterEach(async () => {
    await rm(tmp, { recursive: true, force: true });
  });

  it("summarizes files and writes cache", async () => {
    await mkdir(join(tmp, "src"), { recursive: true });
    await writeFile(join(tmp, "src", "a.ts"), "export function foo() { return 1; }\n", "utf-8");
    await writeFile(join(tmp, "src", "b.ts"), "export const bar = 2;\n", "utf-8");

    const graph: CodeGraph = {
      nodes: [
        { id: "f1", kind: "file", name: "a.ts", file: "src/a.ts" },
        { id: "f2", kind: "file", name: "b.ts", file: "src/b.ts" },
      ],
      edges: [],
    };

    let callCount = 0;
    const summarizeFn = async (_system: string, user: string): Promise<string> => {
      callCount++;
      return "summary for " + (user.includes("a.ts") ? "a" : "b");
    };

    const result = await explainGraph(tmp, graph, join(tmp, ".vibeproof"), {
      summarizeFn,
      concurrency: 2,
    });

    expect(result.skipped).toBe(false);
    expect(result.explained).toBe(2);
    expect(result.cached).toBe(0);
    expect(callCount).toBe(2);

    expect(graph.nodes[0]!.meta?.summary).toBe("summary for a");
    expect(graph.nodes[1]!.meta?.summary).toBe("summary for b");

    const cacheRaw = await readFile(join(tmp, ".vibeproof", "explanations.json"), "utf-8");
    const cache = JSON.parse(cacheRaw) as Record<string, { hash: string; summary: string }>;
    expect(cache["src/a.ts"]).toBeDefined();
    expect(cache["src/a.ts"].summary).toBe("summary for a");
    expect(cache["src/b.ts"]).toBeDefined();
    expect(cache["src/b.ts"].summary).toBe("summary for b");
  });

  it("uses cache on second run without calling LLM", async () => {
    await mkdir(join(tmp, "src"), { recursive: true });
    await writeFile(join(tmp, "src", "a.ts"), "export function foo() { return 1; }\n", "utf-8");
    await writeFile(join(tmp, "src", "b.ts"), "export const bar = 2;\n", "utf-8");

    const graph: CodeGraph = {
      nodes: [
        { id: "f1", kind: "file", name: "a.ts", file: "src/a.ts" },
        { id: "f2", kind: "file", name: "b.ts", file: "src/b.ts" },
      ],
      edges: [],
    };

    const summarizeFn = async (_system: string, user: string): Promise<string> => {
      return "summary for " + (user.includes("a.ts") ? "a" : "b");
    };

    // First run
    await explainGraph(tmp, graph, join(tmp, ".vibeproof"), { summarizeFn });

    let secondCallCount = 0;
    const secondSummarizeFn = async (_system: string, _user: string): Promise<string> => {
      secondCallCount++;
      return "should not be called";
    };

    const graph2: CodeGraph = {
      nodes: [
        { id: "f1", kind: "file", name: "a.ts", file: "src/a.ts" },
        { id: "f2", kind: "file", name: "b.ts", file: "src/b.ts" },
      ],
      edges: [],
    };

    const result2 = await explainGraph(tmp, graph2, join(tmp, ".vibeproof"), {
      summarizeFn: secondSummarizeFn,
    });

    expect(result2.skipped).toBe(false);
    expect(result2.explained).toBe(0);
    expect(result2.cached).toBe(2);
    expect(secondCallCount).toBe(0);

    expect(graph2.nodes[0]!.meta?.summary).toBe("summary for a");
    expect(graph2.nodes[1]!.meta?.summary).toBe("summary for b");
  });
});

describe("llmConfigFromEnv", () => {
  it("returns null when required keys are missing", () => {
    expect(llmConfigFromEnv({})).toBeNull();
    expect(llmConfigFromEnv({ VIBEPROOF_LLM_BASE_URL: "http://x" })).toBeNull();
    expect(llmConfigFromEnv({ VIBEPROOF_LLM_API_KEY: "k" })).toBeNull();
    expect(llmConfigFromEnv({ VIBEPROOF_LLM_MODEL: "m" })).toBeNull();
    expect(
      llmConfigFromEnv({
        VIBEPROOF_LLM_BASE_URL: "http://x",
        VIBEPROOF_LLM_API_KEY: "k",
      })
    ).toBeNull();
  });

  it("returns config with openai default when all keys present", () => {
    const env = {
      VIBEPROOF_LLM_BASE_URL: "http://localhost:8080",
      VIBEPROOF_LLM_API_KEY: "secret-key",
      VIBEPROOF_LLM_MODEL: "gpt-4",
    };
    const cfg = llmConfigFromEnv(env);
    expect(cfg).toEqual({
      baseUrl: "http://localhost:8080",
      apiKey: "secret-key",
      model: "gpt-4",
      format: "openai",
    });
  });

  it("respects anthropic format", () => {
    const env = {
      VIBEPROOF_LLM_BASE_URL: "https://api.anthropic.com",
      VIBEPROOF_LLM_API_KEY: "anthro-key",
      VIBEPROOF_LLM_MODEL: "claude-3-haiku-20240307",
      VIBEPROOF_LLM_FORMAT: "anthropic",
    };
    const cfg = llmConfigFromEnv(env);
    expect(cfg).toEqual({
      baseUrl: "https://api.anthropic.com",
      apiKey: "anthro-key",
      model: "claude-3-haiku-20240307",
      format: "anthropic",
    });
  });

  it("ignores whitespace-only values", () => {
    const env = {
      VIBEPROOF_LLM_BASE_URL: "   ",
      VIBEPROOF_LLM_API_KEY: "k",
      VIBEPROOF_LLM_MODEL: "m",
    };
    expect(llmConfigFromEnv(env)).toBeNull();
  });
});
