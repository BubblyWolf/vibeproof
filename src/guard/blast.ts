import type { CodeGraph, GraphEdge, GraphNode } from "../graph/types.js";
import type { BlastRadius } from "./types.js";

export function resolveModuleToFile(
  moduleSpec: string,
  graph: CodeGraph
): string | null {
  const normalized = moduleSpec.replace(/\\/g, "/").replace(/^\.\//, "");

  // Try exact match against file node ids
  const fileNodes = graph.nodes.filter(
    (node): node is GraphNode & { file: string } => node.kind === "file"
  );

  const nodeIds = fileNodes.map((node) => node.id);

  // Exact match
  if (nodeIds.includes(normalized)) {
    return normalized;
  }

  // Try with extension stripping and re-adding
  const extensions = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
  const stemMatch = /\.(js|jsx|mjs|cjs|ts|tsx)$/.exec(normalized);

  const stem = stemMatch ? normalized.slice(0, -stemMatch[0].length) : normalized;

  for (const ext of extensions) {
    const candidate = stem + ext;
    if (nodeIds.includes(candidate)) {
      return candidate;
    }
  }

  // Match by basename
  const basename = normalized.split("/").pop();
  if (basename) {
    const stripExt = (s: string) => s.replace(/\.(js|jsx|mjs|cjs|ts|tsx)$/, "");
    const baseStem = stripExt(basename);
    for (const nodeId of nodeIds) {
      const nodeBase = nodeId.split("/").pop() ?? "";
      if (stripExt(nodeBase) === baseStem) {
        return nodeId;
      }
    }
  }

  return null;
}

export function blastRadius(
  graph: CodeGraph,
  changedFiles: string[]
): BlastRadius {
  // Build reverse adjacency: file -> files that import it (dependents)
  const reverseMap = new Map<string, string[]>();

  for (const edge of graph.edges) {
    if (edge.kind === "imports") {
      const dependents = reverseMap.get(edge.to) ?? [];
      if (!dependents.includes(edge.from)) {
        dependents.push(edge.from);
      }
      reverseMap.set(edge.to, dependents);
    }
  }

  const uniqueChangedFiles = Array.from(new Set(changedFiles)).sort();
  const affected = new Set<string>();

  // BFS from each changed file over reverse map
  for (const startFile of uniqueChangedFiles) {
    const visited = new Set<string>();
    const queue: string[] = [startFile];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);

      // Don't mark the starting changed file as affected
      if (current !== startFile) {
        affected.add(current);
      }

      const dependents = reverseMap.get(current) ?? [];
      for (const dependent of dependents) {
        if (!visited.has(dependent)) {
          queue.push(dependent);
        }
      }
    }
  }

  // Remove any changed files that might have been collected
  for (const changedFile of uniqueChangedFiles) {
    affected.delete(changedFile);
  }

  const affectedFiles = Array.from(affected).sort();

  return {
    changedFiles: uniqueChangedFiles,
    affectedFiles,
  };
}
