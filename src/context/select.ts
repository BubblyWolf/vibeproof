export interface SeedScore {
  file: string;
  score: number;
}

const STOPWORDS = new Set([
  "the", "a", "an", "of", "to", "in", "for", "and", "or",
  "flow", "code", "file", "how", "does", "is", "it",
]);

function tokenizeQuery(query: string): string[] {
  const lower = query.toLowerCase();
  const tokens = lower.split(/[^a-z0-9]+/);
  return tokens.filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function countMatches(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  let count = 0;
  for (const term of terms) {
    if (lower.includes(term)) {
      count++;
    }
  }
  return count;
}

export function selectSeeds(graph: CodeGraph, query: string): SeedScore[] {
  const terms = tokenizeQuery(query);
  const fileNodes = graph.nodes.filter((n) => n.kind === "file");

  if (terms.length === 0) {
    return fileNodes
      .map((n) => ({ file: n.id, score: 0 }))
      .sort((a, b) => a.file.localeCompare(b.file));
  }

  const definesEdges = new Map<string, string[]>(); // file -> function names defined in it
  const handlesEdges = new Map<string, string[]>(); // file -> route names handled by it

  for (const edge of graph.edges) {
    if (edge.kind === "defines") {
      const fromNode = graph.nodes.find((n) => n.id === edge.from);
      const toNode = graph.nodes.find((n) => n.id === edge.to);
      if (fromNode?.kind === "file" && toNode?.kind === "function") {
        const arr = definesEdges.get(fromNode.id) ?? [];
        arr.push(toNode.name);
        definesEdges.set(fromNode.id, arr);
      }
    }
    if (edge.kind === "handles") {
      const fromNode = graph.nodes.find((n) => n.id === edge.from);
      const toNode = graph.nodes.find((n) => n.id === edge.to);
      if (fromNode?.kind === "file" && toNode?.kind === "route") {
        const arr = handlesEdges.get(fromNode.id) ?? [];
        arr.push(toNode.name, toNode.id);
        handlesEdges.set(fromNode.id, arr);
      }
    }
  }

  const scores: SeedScore[] = [];

  for (const node of fileNodes) {
    let score = 0;

    // Path/basename matches
    score += countMatches(node.id, terms) * 3;
    score += countMatches(node.name, terms) * 3;

    // Directory segments
    const dirParts = node.id.split("/").slice(0, -1);
    for (const part of dirParts) {
      score += countMatches(part, terms) * 1;
    }

    // Function definitions in file
    const funcNames = definesEdges.get(node.id) ?? [];
    for (const name of funcNames) {
      score += countMatches(name, terms) * 2;
    }

    // Routes handled by file
    const routeNames = handlesEdges.get(node.id) ?? [];
    for (const name of routeNames) {
      score += countMatches(name, terms) * 2;
    }

    if (score > 0) {
      scores.push({ file: node.id, score });
    }
  }

  if (scores.length === 0) {
    return fileNodes
      .map((n) => ({ file: n.id, score: 0 }))
      .sort((a, b) => a.file.localeCompare(b.file));
  }

  scores.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.file.localeCompare(b.file);
  });

  return scores;
}

// Import types for TypeScript compilation
import type { CodeGraph } from "../graph/types.js";