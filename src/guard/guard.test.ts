import { describe, it, expect } from "vitest";
import type { Baseline } from "../baseline/types.js";
import type { CodeGraph } from "../graph/types.js";
import { diffSnapshots } from "./diff.js";
import { blastRadius, resolveModuleToFile } from "./blast.js";

describe("diffSnapshots", () => {
  it("detects unchanged, changed, removed, and added snapshots", () => {
    const base: Baseline = {
      capturedAt: "2024-01-01T00:00:00Z",
      snapshots: [
        {
          id: "snapshot-1",
          kind: "http",
          key: { method: "GET", path: "/api/users" },
          value: { status: 200, body: ["alice", "bob"] },
        },
        {
          id: "snapshot-2",
          kind: "function",
          key: { module: "./math.js", name: "add" },
          value: { result: 42 },
        },
        {
          id: "snapshot-3",
          kind: "function",
          key: { module: "./math.js", name: "subtract" },
          value: { result: 0 },
        },
      ],
    };

    const current: Baseline = {
      capturedAt: "2024-01-02T00:00:00Z",
      snapshots: [
        // snapshot-1: unchanged
        {
          id: "snapshot-1",
          kind: "http",
          key: { method: "GET", path: "/api/users" },
          value: { status: 200, body: ["alice", "bob"] },
        },
        // snapshot-2: changed
        {
          id: "snapshot-2",
          kind: "function",
          key: { module: "./math.js", name: "add" },
          value: { result: 99 },
        },
        // snapshot-4: added
        {
          id: "snapshot-4",
          kind: "http",
          key: { method: "POST", path: "/api/users" },
          value: { status: 201, body: { id: "charlie" } },
        },
        // snapshot-3: removed (not in current)
      ],
    };

    const { changes, unchanged } = diffSnapshots(base, current);

    expect(unchanged).toBe(1);

    expect(changes).toHaveLength(3);

    // Deterministic ordering by id
    expect(changes[0].id).toBe("snapshot-2");
    expect(changes[0].kind).toBe("changed");
    expect(changes[0].before).toEqual({ result: 42 });
    expect(changes[0].after).toEqual({ result: 99 });
    expect(changes[0].key).toEqual({ module: "./math.js", name: "add" });

    expect(changes[1].id).toBe("snapshot-3");
    expect(changes[1].kind).toBe("removed");
    expect(changes[1].before).toEqual({ result: 0 });
    expect(changes[1].key).toEqual({ module: "./math.js", name: "subtract" });

    expect(changes[2].id).toBe("snapshot-4");
    expect(changes[2].kind).toBe("added");
    expect(changes[2].after).toEqual({ status: 201, body: { id: "charlie" } });
    expect(changes[2].key).toEqual({ method: "POST", path: "/api/users" });
  });

  it("handles empty baselines", () => {
    const base: Baseline = {
      capturedAt: "2024-01-01T00:00:00Z",
      snapshots: [],
    };
    const current: Baseline = {
      capturedAt: "2024-01-02T00:00:00Z",
      snapshots: [],
    };

    const { changes, unchanged } = diffSnapshots(base, current);

    expect(changes).toHaveLength(0);
    expect(unchanged).toBe(0);
  });

  it("detects changes in error field", () => {
    const base: Baseline = {
      capturedAt: "2024-01-01T00:00:00Z",
      snapshots: [
        {
          id: "err-1",
          kind: "function",
          key: { name: "fail" },
          value: null,
          error: "old error",
        },
      ],
    };

    const current: Baseline = {
      capturedAt: "2024-01-02T00:00:00Z",
      snapshots: [
        {
          id: "err-1",
          kind: "function",
          key: { name: "fail" },
          value: null,
          error: "new error",
        },
      ],
    };

    const { changes, unchanged } = diffSnapshots(base, current);

    expect(unchanged).toBe(0);
    expect(changes).toHaveLength(1);
    expect(changes[0].kind).toBe("changed");
  });
});

describe("blastRadius", () => {
  const graph: CodeGraph = {
    nodes: [
      { id: "a.ts", kind: "file", name: "a.ts", file: "a.ts" },
      { id: "b.ts", kind: "file", name: "b.ts", file: "b.ts" },
      { id: "c.ts", kind: "file", name: "c.ts", file: "c.ts" },
    ],
    edges: [
      { from: "a.ts", to: "b.ts", kind: "imports" },
      { from: "b.ts", to: "c.ts", kind: "imports" },
    ],
  };

  it("finds transitive dependents via reverse imports", () => {
    const result = blastRadius(graph, ["c.ts"]);

    expect(result.changedFiles).toEqual(["c.ts"]);
    expect(result.affectedFiles).toContain("b.ts");
    expect(result.affectedFiles).toContain("a.ts");
    expect(result.affectedFiles).toHaveLength(2);
  });

  it("returns empty affected when no dependents", () => {
    const result = blastRadius(graph, ["a.ts"]);

    expect(result.changedFiles).toEqual(["a.ts"]);
    expect(result.affectedFiles).toHaveLength(0);
  });

  it("handles multiple changed files", () => {
    const result = blastRadius(graph, ["b.ts", "c.ts"]);

    expect(result.changedFiles).toEqual(["b.ts", "c.ts"]);
    // a.ts depends on b.ts, so it's affected by b.ts change
    expect(result.affectedFiles).toContain("a.ts");
    // b.ts is a changed file, not in affected
    expect(result.affectedFiles).not.toContain("b.ts");
    expect(result.affectedFiles).not.toContain("c.ts");
  });

  it("deduplicates affected files from multiple paths", () => {
    // Add another path to c.ts
    const graphWithExtra: CodeGraph = {
      nodes: [
        { id: "a.ts", kind: "file", name: "a.ts", file: "a.ts" },
        { id: "b.ts", kind: "file", name: "b.ts", file: "b.ts" },
        { id: "c.ts", kind: "file", name: "c.ts", file: "c.ts" },
        { id: "d.ts", kind: "file", name: "d.ts", file: "d.ts" },
      ],
      edges: [
        { from: "a.ts", to: "b.ts", kind: "imports" },
        { from: "b.ts", to: "c.ts", kind: "imports" },
        { from: "d.ts", to: "c.ts", kind: "imports" },
      ],
    };

    const result = blastRadius(graphWithExtra, ["c.ts"]);

    expect(result.affectedFiles).toContain("a.ts");
    expect(result.affectedFiles).toContain("b.ts");
    expect(result.affectedFiles).toContain("d.ts");
    expect(result.affectedFiles).toHaveLength(3);
  });
});

describe("resolveModuleToFile", () => {
  const graph: CodeGraph = {
    nodes: [
      { id: "src/utils/math.ts", kind: "file", name: "math.ts", file: "src/utils/math.ts" },
      { id: "src/components/Button.tsx", kind: "file", name: "Button.tsx", file: "src/components/Button.tsx" },
      { id: "lib/index.mjs", kind: "file", name: "index.mjs", file: "lib/index.mjs" },
    ],
    edges: [],
  };

  it("resolves exact match", () => {
    expect(resolveModuleToFile("src/utils/math.ts", graph)).toBe("src/utils/math.ts");
  });

  it("strips leading ./", () => {
    expect(resolveModuleToFile("./src/utils/math.ts", graph)).toBe("src/utils/math.ts");
  });

  it("resolves with extension substitution", () => {
    expect(resolveModuleToFile("./math.js", graph)).toBe("src/utils/math.ts");
  });

  it("resolves by basename", () => {
    expect(resolveModuleToFile("Button.tsx", graph)).toBe("src/components/Button.tsx");
  });

  it("resolves .mjs extension", () => {
    expect(resolveModuleToFile("index.mjs", graph)).toBe("lib/index.mjs");
  });

  it("returns null for unmatched module", () => {
    expect(resolveModuleToFile("nonexistent.js", graph)).toBeNull();
  });

  it("normalizes backslashes to forward slashes", () => {
    expect(resolveModuleToFile("src\\utils\\math.ts", graph)).toBe("src/utils/math.ts");
  });
});
