import { loadConfig } from "../config.js";
import { buildGraph } from "../graph/build.js";
import { buildContextPack } from "../context/pack.js";

export interface ContextOptions {
  budget?: string;
}

export async function contextCommand(
  query: string,
  opts: ContextOptions = {},
): Promise<void> {
  const root = ".";
  const config = await loadConfig(root);
  const graph = await buildGraph(root, config);
  const budget = Number.parseInt(opts.budget ?? "8000", 10) || 8000;
  const pack = await buildContextPack(root, graph, query, budget);

  console.log(pack.text);

  const omitted = pack.skippedFiles.length
    ? `, ${pack.skippedFiles.length} omitted`
    : "";
  console.error(
    `Packed ${pack.includedFiles.length} file(s), ~${pack.estimatedTokens} tokens (budget ${budget})${omitted}.`,
  );
}