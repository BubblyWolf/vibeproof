import { describe, it, expect } from "vitest";
import { renderMarkdown } from "./markdown.js";
import type { CodeGraph } from "../graph/types.js";

describe("renderMarkdown", () => {
  it("renders a complete report with correct sections and ordering", () => {
    const graph: CodeGraph = {
      nodes: [
        {
          id: "file1",
          kind: "file",
          name: "src/controllers/user.ts",
          file: "src/controllers/user.ts",
          loc: 150,
          meta: {
            risk: {
              score: 85,
              level: "high",
              reasons: ["Complex branching", "No tests"],
            },
          },
        },
        {
          id: "file2",
          kind: "file",
          name: "src/utils/helpers.ts",
          file: "src/utils/helpers.ts",
          loc: 45,
          meta: {
            risk: {
              score: 15,
              level: "low",
              reasons: ["Well tested"],
            },
          },
        },
        {
          id: "func1",
          kind: "function",
          name: "getUser",
          file: "src/controllers/user.ts",
          line: 10,
        },
        {
          id: "route1",
          kind: "route",
          name: "GET /users/:id",
          file: "src/controllers/user.ts",
          meta: {
            method: "GET",
            path: "/users/:id",
          },
        },
      ],
      edges: [
        { from: "file2", to: "file1", kind: "imports" },
        { from: "file1", to: "func1", kind: "defines" },
      ],
      generatedAt: "2024-01-15T10:30:00Z",
      root: "/project",
    };

    const result = renderMarkdown(graph);

    // Contains file names
    expect(result).toContain("user.ts");
    expect(result).toContain("helpers.ts");

    // Contains risk hotspots section
    expect(result).toContain("## Risk hotspots");

    // Contains route
    expect(result).toContain("## Routes");
    expect(result).toContain("GET /users/:id");

    // High-risk file appears before low-risk file in the table
    const highIndex = result.indexOf("user.ts");
    const lowIndex = result.indexOf("helpers.ts");
    expect(highIndex).toBeGreaterThan(0);
    expect(lowIndex).toBeGreaterThan(0);
    expect(highIndex).toBeLessThan(lowIndex);

    // Contains summary counts
    expect(result).toContain("2 files");
    expect(result).toContain("1 functions");
    expect(result).toContain("1 routes");

    // Contains most depended-on section
    expect(result).toContain("## Most depended-on");
  });

  it("handles empty graph gracefully", () => {
    const graph: CodeGraph = {
      nodes: [],
      edges: [],
    };

    const result = renderMarkdown(graph);

    expect(result).toContain("# vibeproof");
    expect(result).toContain("0 files");
    expect(result).toContain("No risk data available");
  });
});
