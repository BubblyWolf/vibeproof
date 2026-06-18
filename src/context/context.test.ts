import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { selectSeeds, type SeedScore } from "./select.js";
import { buildContextPack, type ContextPack } from "./pack.js";
import type { CodeGraph, GraphNode, GraphEdge } from "../graph/types.js";

function createGraph(nodes: GraphNode[], edges: GraphEdge[]): CodeGraph {
  return { nodes, edges };
}

describe("selectSeeds", () => {
  it("ranks checkout.ts above profile.ts for 'checkout flow' query", () => {
    const nodes: GraphNode[] = [
      { id: "src/checkout.ts", kind: "file", name: "checkout.ts", file: "src/checkout.ts" },
      { id: "src/profile.ts", kind: "file", name: "profile.ts", file: "src/profile.ts" },
      { id: "processCheckout", kind: "function", name: "processCheckout", file: "src/checkout.ts" },
    ];
    const edges: GraphEdge[] = [
      { from: "src/checkout.ts", to: "processCheckout", kind: "defines" },
    ];
    const graph = createGraph(nodes, edges);

    const seeds = selectSeeds(graph, "checkout flow");

    expect(seeds.length).toBeGreaterThanOrEqual(1);
    expect(seeds[0].file).toBe("src/checkout.ts");
    expect(seeds[0].score).toBeGreaterThan(0);

    const profileScore = seeds.find((s) => s.file === "src/profile.ts");
    if (profileScore) {
      expect(profileScore.score).toBeLessThan(seeds[0].score);
    }
  });

  it("returns all files with score 0 when no terms match", () => {
    const nodes: GraphNode[] = [
      { id: "src/a.ts", kind: "file", name: "a.ts", file: "src/a.ts" },
      { id: "src/b.ts", kind: "file", name: "b.ts", file: "src/b.ts" },
    ];
    const edges: GraphEdge[] = [];
    const graph = createGraph(nodes, edges);

    const seeds = selectSeeds(graph, "xyz123 nonexistent");

    expect(seeds.length).toBe(2);
    expect(seeds[0].score).toBe(0);
    expect(seeds[1].score).toBe(0);
    expect(seeds.map((s) => s.file)).toEqual(["src/a.ts", "src/b.ts"]);
  });
});

describe("buildContextPack", () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), "vibeproof-test-"));
    await writeFile(
      join(tmpDir, "a.ts"),
      'import { b } from "./b";\nexport const a = b + 1;\n',
    );
    await writeFile(
      join(tmpDir, "b.ts"),
      "export const b = 42;\n",
    );
  });

  afterAll(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  it("includes both files with large budget and contains fenced code blocks", async () => {
    const nodes: GraphNode[] = [
      { id: "a.ts", kind: "file", name: "a.ts", file: "a.ts" },
      { id: "b.ts", kind: "file", name: "b.ts", file: "b.ts" },
      { id: "helper", kind: "function", name: "helper", file: "a.ts" },
    ];
    const edges: GraphEdge[] = [
      { from: "a.ts", to: "helper", kind: "defines" },
      { from: "a.ts", to: "b.ts", kind: "imports" },
    ];
    const graph = createGraph(nodes, edges);

    const pack = await buildContextPack(tmpDir, graph, "a", 100000);

    expect(pack.includedFiles).toContain("a.ts");
    expect(pack.includedFiles).toContain("b.ts");
    expect(pack.text).toContain("a.ts");
    expect(pack.text).toContain("b.ts");
    expect(pack.text).toContain("```ts");
    expect(pack.text).toContain("import { b } from");
    expect(pack.text).toContain("export const b = 42");
    expect(pack.skippedFiles.length).toBe(0);
    expect(pack.estimatedTokens).toBeGreaterThan(0);
  });

  it("truncates first seed and reports skipped files with tiny budget", async () => {
    const nodes: GraphNode[] = [
      { id: "a.ts", kind: "file", name: "a.ts", file: "a.ts" },
      { id: "b.ts", kind: "file", name: "b.ts", file: "b.ts" },
    ];
    const edges: GraphEdge[] = [
      { from: "a.ts", to: "b.ts", kind: "imports" },
    ];
    const graph = createGraph(nodes, edges);

    const pack = await buildContextPack(tmpDir, graph, "a", 5);

    expect(pack.includedFiles.length).toBeGreaterThanOrEqual(1);
    expect(pack.includedFiles[0]).toBe("a.ts");
    expect(pack.text).toContain("[truncated]");
    expect(pack.skippedFiles.length).toBeGreaterThan(0);
    expect(pack.skippedFiles).toContain("b.ts");
  });
});