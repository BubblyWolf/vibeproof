import { mkdir, writeFile, readFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { CodeGraph } from "./types.js";

export async function saveGraph(
  graph: CodeGraph,
  storeDir: string
): Promise<string> {
  await mkdir(storeDir, { recursive: true });
  const filePath = join(storeDir, "graph.json");
  await writeFile(filePath, JSON.stringify(graph, null, 2), "utf-8");
  return filePath;
}

export async function loadGraph(storeDir: string): Promise<CodeGraph | null> {
  const filePath = join(storeDir, "graph.json");
  try {
    await access(filePath);
  } catch {
    return null;
  }
  const content = await readFile(filePath, "utf-8");
  return JSON.parse(content) as CodeGraph;
}

export async function exportGraph(
  graph: CodeGraph,
  outFile: string
): Promise<void> {
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, JSON.stringify(graph, null, 2), "utf-8");
}
