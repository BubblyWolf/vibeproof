import type { CodeGraph, GraphNode } from "../graph/types.js";

function getRiskScore(node: GraphNode): number {
  return node.meta?.risk?.score ?? 0;
}

function getRiskLevel(node: GraphNode): string {
  return node.meta?.risk?.level ?? "low";
}

function getRiskReasons(node: GraphNode): string[] {
  return node.meta?.risk?.reasons ?? [];
}

function basename(filePath: string): string {
  return filePath.replace(/\\/g, "/").split("/").pop() ?? filePath;
}

function escapeMdTable(str: string): string {
  return str.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

export function renderMarkdown(graph: CodeGraph): string {
  const fileNodes = graph.nodes.filter(n => n.kind === "file");
  const functionNodes = graph.nodes.filter(n => n.kind === "function");
  const routeNodes = graph.nodes.filter(n => n.kind === "route");
  const importEdges = graph.edges.filter(e => e.kind === "imports");

  const totalImports = importEdges.length;
  const totalCalls = graph.edges.filter(e => e.kind === "calls").length;

  // Top 10 risk hotspots
  const hotspots = [...fileNodes]
    .sort((a, b) => getRiskScore(b) - getRiskScore(a))
    .slice(0, 10);

  // Routes
  const routes = [...routeNodes].sort((a, b) => {
    const aPath = a.meta?.path ?? a.name;
    const bPath = b.meta?.path ?? b.name;
    return aPath.localeCompare(bPath);
  });

  // Most depended-on files (top 5 by imports-in)
  const importsInCount = new Map<string, number>();
  for (const edge of importEdges) {
    importsInCount.set(edge.to, (importsInCount.get(edge.to) ?? 0) + 1);
  }

  const mostDepended = [...fileNodes]
    .map(n => ({ node: n, count: importsInCount.get(n.id) ?? 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const lines: string[] = [];

  lines.push("# vibeproof — code map");
  lines.push("");
  lines.push(`Generated: ${graph.generatedAt ?? new Date().toISOString()}`);
  lines.push(`Root: ${graph.root ?? "."}`);
  lines.push("");
  lines.push(`**Summary:** ${fileNodes.length} files, ${functionNodes.length} functions, ${routeNodes.length} routes, ${totalImports} imports, ${totalCalls} calls.`);
  lines.push("");

  // Risk hotspots
  lines.push("## Risk hotspots");
  lines.push("");
  if (hotspots.length > 0) {
    lines.push("| File | Level | Score | Top reason |");
    lines.push("|------|-------|-------|------------|");
    for (const h of hotspots) {
      const reasons = getRiskReasons(h);
      const firstReason = reasons.length > 0 ? reasons[0] : "—";
      const name = escapeMdTable(basename(h.name));
      const level = getRiskLevel(h);
      const score = getRiskScore(h);
      lines.push(`| ${name} | ${level} | ${score} | ${escapeMdTable(firstReason)} |`);
    }
  } else {
    lines.push("No risk data available.");
  }
  lines.push("");

  // Routes
  if (routes.length > 0) {
    lines.push("## Routes");
    lines.push("");
    for (const r of routes) {
      const method = r.meta?.method ?? "GET";
      const path = r.meta?.path ?? r.name;
      lines.push(`- \`${method} ${path}\``);
    }
    lines.push("");
  }

  // File summaries (only present when `map --explain` was run)
  const summarized = fileNodes
    .filter((n) => typeof n.meta?.summary === "string" && n.meta.summary)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (summarized.length > 0) {
    lines.push("## File summaries");
    lines.push("");
    for (const n of summarized) {
      lines.push(`- \`${n.id}\` — ${escapeMdTable(String(n.meta?.summary))}`);
    }
    lines.push("");
  }

  // Most depended-on files
  lines.push("## Most depended-on files");
  lines.push("");
  if (mostDepended.length > 0 && mostDepended[0].count > 0) {
    for (let i = 0; i < mostDepended.length; i++) {
      const { node, count } = mostDepended[i];
      lines.push(`${i + 1}. \`${escapeMdTable(basename(node.name))}\` — ${count} import${count === 1 ? "" : "s"} in`);
    }
  } else {
    lines.push("No import dependencies detected.");
  }
  lines.push("");

  return lines.join("\n");
}
