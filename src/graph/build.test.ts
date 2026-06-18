import { test, expect, afterAll } from "vitest";
import { mkdtemp, writeFile, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildGraph } from "./build.js";

test("buildGraph creates nodes, edges, routes, and risk scores", async () => {
  const tmpDir = await mkdtemp(join(tmpdir(), "vibeproof-test-"));

  const aTs = join(tmpDir, "a.ts");
  const bTs = join(tmpDir, "b.ts");
  const cTs = join(tmpDir, "c.ts");

  await writeFile(
    bTs,
    `export function helper() { return 42; }\nexport function unused() { return 0; }\n`
  );
  await writeFile(
    aTs,
    `import { helper } from "./b.js";\nexport function main() { return helper(); }\n`
  );
  await writeFile(
    cTs,
    `import express from "express";\nconst app = express();\napp.get("/health", (req, res) => { res.send("ok"); });\n`
  );

  const graph = await buildGraph(tmpDir, {
    include: ["**/*.ts"],
    exclude: ["node_modules"],
  });

  // File nodes exist
  const fileIds = graph.nodes.filter((n) => n.kind === "file").map((n) => n.id);
  expect(fileIds).toContain("a.ts");
  expect(fileIds).toContain("b.ts");
  expect(fileIds).toContain("c.ts");

  // Imports edge a.ts -> b.ts
  const importsEdge = graph.edges.find(
    (e) => e.kind === "imports" && e.from === "a.ts" && e.to === "b.ts"
  );
  expect(importsEdge).toBeDefined();

  // Route node exists
  const routeNodes = graph.nodes.filter((n) => n.kind === "route");
  expect(routeNodes.length).toBeGreaterThanOrEqual(1);
  expect(routeNodes.some((n) => n.id === 'route:GET /health')).toBe(true);

  // Handles edge route -> c.ts
  const handlesEdge = graph.edges.find(
    (e) => e.kind === "handles" && e.to === "c.ts"
  );
  expect(handlesEdge).toBeDefined();

  // Every file node has risk score
  const fileNodes = graph.nodes.filter((n) => n.kind === "file");
  expect(fileNodes.length).toBeGreaterThan(0);
  for (const node of fileNodes) {
    expect(node.meta).toBeDefined();
    const risk = node.meta!.risk as { score: number; level: string; reasons: unknown[] };
    expect(risk).toBeDefined();
    expect(typeof risk.score).toBe("number");
    expect(risk.level).toMatch(/^(low|medium|high)$/);
    expect(Array.isArray(risk.reasons)).toBe(true);
  }

  // Calls edge: main -> helper (conservative: same file or imported file)
  const callsEdge = graph.edges.find(
    (e) => e.kind === "calls" && e.from === "a.ts#main" && e.to === "b.ts#helper"
  );
  expect(callsEdge).toBeDefined();

  // Clean up
  await rmdir(tmpDir, { recursive: true });
});
