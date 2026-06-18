import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { estimateTokens } from "./tokens.js";
import { selectSeeds } from "./select.js";
import type { CodeGraph, GraphEdge } from "../graph/types.js";

export interface ContextPack {
  text: string;
  includedFiles: string[];
  skippedFiles: string[];
  estimatedTokens: number;
  query: string;
  budget: number;
}

function getLangFromExt(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "ts":
      return "ts";
    case "tsx":
      return "tsx";
    case "js":
      return "js";
    case "jsx":
      return "jsx";
    case "json":
      return "json";
    default:
      return "";
  }
}

function getRelationshipNotes(
  file: string,
  graph: CodeGraph,
  includedFiles: Set<string>,
): string {
  const imports: string[] = [];
  const importedBy: string[] = [];

  for (const edge of graph.edges) {
    if (edge.kind === "imports") {
      if (edge.from === file && includedFiles.has(edge.to)) {
        imports.push(edge.to);
      }
      if (edge.to === file && includedFiles.has(edge.from)) {
        importedBy.push(edge.from);
      }
    }
  }

  const notes: string[] = [];
  if (imports.length > 0) {
    notes.push(`imports: ${imports.sort().join(", ")}`);
  }
  if (importedBy.length > 0) {
    notes.push(`imported by: ${importedBy.sort().join(", ")}`);
  }

  return notes.join(" · ");
}

export async function buildContextPack(
  root: string,
  graph: CodeGraph,
  query: string,
  budgetTokens: number,
): Promise<ContextPack> {
  const seeds = selectSeeds(graph, query);

  // Take top seeds: those with score>0, or up to 3 by path if none
  const topSeeds =
    seeds.filter((s) => s.score > 0).length > 0
      ? seeds.filter((s) => s.score > 0)
      : seeds.slice(0, 3);

  const seedFiles = topSeeds.map((s) => s.file);
  const seedSet = new Set(seedFiles);

  // Build priority-ordered file list
  const priorityList: string[] = [...seedFiles];

  // Dependencies: files seeds import
  const dependencies: string[] = [];
  for (const edge of graph.edges) {
    if (edge.kind === "imports" && seedSet.has(edge.from) && !seedSet.has(edge.to)) {
      dependencies.push(edge.to);
    }
  }
  // Deduplicate while preserving first-seen order
  const depSet = new Set<string>();
  for (const f of dependencies) {
    if (!depSet.has(f)) {
      depSet.add(f);
      priorityList.push(f);
    }
  }

  // Dependents: files that import seeds
  const dependents: string[] = [];
  for (const edge of graph.edges) {
    if (edge.kind === "imports" && seedSet.has(edge.to) && !seedSet.has(edge.from) && !depSet.has(edge.from)) {
      dependents.push(edge.from);
    }
  }
  // Deduplicate while preserving first-seen order
  const seen = new Set(priorityList);
  for (const f of dependents) {
    if (!seen.has(f)) {
      seen.add(f);
      priorityList.push(f);
    }
  }

  // Add remaining file nodes not yet in list
  const fileNodes = graph.nodes.filter((n) => n.kind === "file");
  for (const node of fileNodes) {
    if (!seen.has(node.id)) {
      seen.add(node.id);
      priorityList.push(node.id);
    }
  }

  const includedFiles: string[] = [];
  const skippedFiles: string[] = [];
  // Per-file markdown overhead (heading + code fences + files-list entry) and a
  // small base for the header, so the final pack respects the token budget.
  const PER_FILE_OVERHEAD = 16;
  const BASE_OVERHEAD = 24;
  let runningTokens = BASE_OVERHEAD;
  const fileContents = new Map<string, string>();

  // Read all files and estimate tokens
  const fileTokenEstimates = new Map<string, number>();
  for (const file of priorityList) {
    try {
      const content = await readFile(join(root, file), "utf-8");
      fileContents.set(file, content);
      fileTokenEstimates.set(file, estimateTokens(content));
    } catch (err) {
      console.warn(`Warning: could not read ${file}: ${err instanceof Error ? err.message : String(err)}`);
      fileContents.set(file, "");
      fileTokenEstimates.set(file, 0);
    }
  }

  // Greedy inclusion
  let firstSeedHandled = false;
  for (const file of priorityList) {
    const fileTokens = fileTokenEstimates.get(file) ?? 0;

    if (!firstSeedHandled && seedSet.has(file)) {
      // Always include first seed, even if it exceeds budget
      firstSeedHandled = true;
      let content = fileContents.get(file) ?? "";
      if (runningTokens + fileTokens + PER_FILE_OVERHEAD > budgetTokens) {
        const remainingChars = Math.max(
          0,
          (budgetTokens - runningTokens - PER_FILE_OVERHEAD) * 4,
        );
        content = content.slice(0, remainingChars) + "\n[truncated]";
        fileContents.set(file, content);
      }
      includedFiles.push(file);
      runningTokens += estimateTokens(content) + PER_FILE_OVERHEAD;
    } else if (runningTokens + fileTokens + PER_FILE_OVERHEAD <= budgetTokens) {
      includedFiles.push(file);
      runningTokens += fileTokens + PER_FILE_OVERHEAD;
    } else {
      skippedFiles.push(file);
    }
  }

  // Build text
  const includedSet = new Set(includedFiles);

  let text = `# Context pack for: ${query}\n`;
  text += `Budget: ${budgetTokens} tokens · Included ${includedFiles.length} files · ~${runningTokens} tokens\n\n`;

  text += `## Files included\n`;
  for (const file of includedFiles) {
    const note = getRelationshipNotes(file, graph, includedSet);
    text += `- \`${file}\`${note ? ` (${note})` : ""}\n`;
  }
  text += `\n`;

  for (const file of includedFiles) {
    const content = fileContents.get(file) ?? "";
    const lang = getLangFromExt(file);
    text += `## ${file}\n\n`;
    text += `\`\`\`${lang}\n${content}\n\`\`\`\n\n`;
  }

  if (skippedFiles.length > 0) {
    text += `## Omitted (over budget)\n`;
    const shown = skippedFiles.slice(0, 12);
    for (const file of shown) {
      text += `- \`${file}\`\n`;
    }
    if (skippedFiles.length > shown.length) {
      text += `- ...and ${skippedFiles.length - shown.length} more\n`;
    }
    text += `\n`;
  }

  const estimatedTokens = estimateTokens(text);

  return {
    text,
    includedFiles,
    skippedFiles,
    estimatedTokens,
    query,
    budget: budgetTokens,
  };
}