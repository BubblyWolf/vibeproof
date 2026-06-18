import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig } from "../config.js";
import { buildGraph } from "../graph/build.js";
import { saveGraph, exportGraph } from "../graph/store.js";
import { renderHtml } from "../report/html.js";
import { renderMarkdown } from "../report/markdown.js";
import { explainGraph } from "../explain/explain.js";
import type { GraphNode, RiskScore } from "../graph/types.js";

export interface MapOptions {
  export?: string;
  explain?: boolean;
  graph?: boolean;
}

// Above this many files, the force-directed HTML graph becomes an unreadable,
// heavy hairball — so we skip it by default and let the terminal + markdown
// report (which scale to any size) do the work. Pass --graph to force it.
const GRAPH_FILE_LIMIT = 150;

export async function mapCommand(path = ".", opts: MapOptions = {}): Promise<void> {
  const root = path;
  const config = await loadConfig(root);
  const graph = await buildGraph(root, config);

  const storeDir = join(root, config.storeDir);

  if (opts.explain) {
    const result = await explainGraph(root, graph, storeDir);
    if (result.skipped) {
      console.log(
        "Note: --explain needs an LLM. Set VIBEPROOF_LLM_BASE_URL, VIBEPROOF_LLM_API_KEY, VIBEPROOF_LLM_MODEL (and optional VIBEPROOF_LLM_FORMAT=anthropic|openai).",
      );
    } else {
      console.log(`Explained ${result.explained} file(s) (${result.cached} cached).`);
    }
  }

  await saveGraph(graph, storeDir);
  await mkdir(storeDir, { recursive: true });

  if (opts.export) {
    await exportGraph(graph, opts.export);
    console.log(`Graph exported to ${opts.export}`);
  }

  // Markdown report — always written, scales to any project size.
  const mdPath = join(storeDir, "map.md");
  await writeFile(mdPath, renderMarkdown(graph), "utf-8");

  const files = graph.nodes.filter((n: GraphNode) => n.kind === "file");
  const functions = graph.nodes.filter((n: GraphNode) => n.kind === "function");
  const routes = graph.nodes.filter((n: GraphNode) => n.kind === "route");

  // Interactive HTML graph — only for small/connected codebases (or --graph).
  let htmlPath: string | null = null;
  let htmlSkippedReason = "";
  if (opts.graph || files.length <= GRAPH_FILE_LIMIT) {
    htmlPath = join(storeDir, "map.html");
    await writeFile(htmlPath, renderHtml(graph), "utf-8");
  } else {
    htmlSkippedReason = `${files.length} files (> ${GRAPH_FILE_LIMIT}) — pass --graph to force it`;
  }

  // ---- Terminal dashboard (the primary, scales to any size) ----
  const ranked = [...files].sort(
    (a, b) => (b.meta?.risk?.score ?? 0) - (a.meta?.risk?.score ?? 0),
  );
  const high = files.filter((f) => f.meta?.risk?.level === "high").length;
  const medium = files.filter((f) => f.meta?.risk?.level === "medium").length;

  console.log("");
  console.log("🛡️  vibeproof — code map");
  console.log("─".repeat(48));
  console.log(
    `${files.length} files · ${functions.length} functions${routes.length ? ` · ${routes.length} routes` : ""}`,
  );
  console.log(`Risk: ${high} high · ${medium} medium · ${files.length - high - medium} low`);
  console.log("");

  console.log("⚠️  Top risk files (your refactor/test priorities):");
  for (const n of ranked.slice(0, 8)) {
    const risk: RiskScore = n.meta?.risk ?? { score: 0, level: "low", reasons: [] };
    const tag = risk.level === "high" ? "HIGH" : risk.level === "medium" ? "MED " : "low ";
    console.log(
      `  [${tag}] ${n.file}${risk.reasons[0] ? `  — ${risk.reasons[0]}` : ""}`,
    );
  }
  console.log("");
  console.log(`📄 Full report: ${mdPath}`);
  if (htmlPath) {
    console.log(`🖼️  Interactive graph: ${htmlPath}`);
  } else {
    console.log(`🖼️  Graph skipped: ${htmlSkippedReason}`);
  }
}
