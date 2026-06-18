import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CodeGraph, GraphNode } from "../graph/types.js";
import { llmConfigFromEnv, makeSummarizer, type LlmConfig, type SummarizeFn } from "./llm.js";

export { llmConfigFromEnv };
export type { SummarizeFn } from "./llm.js";

export interface ExplainOptions {
  summarizeFn?: SummarizeFn;
  llmConfig?: LlmConfig | null;
  concurrency?: number;
}

export interface ExplainResult {
  explained: number;
  cached: number;
  skipped: boolean;
}

interface CacheEntry {
  hash: string;
  summary: string;
}

interface Cache {
  [filePath: string]: CacheEntry;
}

async function loadCache(storeDir: string): Promise<Cache> {
  try {
    const raw = await readFile(join(storeDir, "explanations.json"), "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Cache;
    }
    return {};
  } catch {
    return {};
  }
}

async function saveCache(storeDir: string, cache: Cache): Promise<void> {
  await mkdir(storeDir, { recursive: true });
  await writeFile(
    join(storeDir, "explanations.json"),
    JSON.stringify(cache, null, 2),
    "utf-8"
  );
}

function computeHash(content: string): string {
  return createHash("sha1").update(content, "utf-8").digest("hex");
}

async function withConcurrencyLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const current = index++;
      await fn(items[current]!);
    }
  }

  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(limit, items.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);
}

export async function explainGraph(
  root: string,
  graph: CodeGraph,
  storeDir: string,
  opts: ExplainOptions = {}
): Promise<ExplainResult> {
  let summarizer: SummarizeFn;

  if (opts.summarizeFn) {
    summarizer = opts.summarizeFn;
  } else {
    const cfg = opts.llmConfig ?? llmConfigFromEnv();
    if (!cfg) {
      return { explained: 0, cached: 0, skipped: true };
    }
    summarizer = makeSummarizer(cfg);
  }

  const cache = await loadCache(storeDir);

  const fileNodes: Array<{ node: GraphNode; filePath: string }> = [];
  for (const node of graph.nodes) {
    if (node.kind === "file") {
      fileNodes.push({ node, filePath: node.file });
    }
  }

  let explained = 0;
  let cached = 0;

  const system = "You summarize source files in ONE concise sentence (max 18 words). Be specific about what the file does. No preamble.";

  await withConcurrencyLimit(fileNodes, opts.concurrency ?? 4, async ({ node, filePath }) => {
    let content: string;
    try {
      content = await readFile(join(root, filePath), "utf-8");
    } catch {
      // Skip unreadable files
      return;
    }

    const hash = computeHash(content);
    const cachedEntry = cache[filePath];

    if (cachedEntry?.hash === hash) {
      node.meta = { ...(node.meta ?? {}), summary: cachedEntry.summary };
      cached++;
      return;
    }

    const lines = content.split(/\r?\n/);
    const firstLines = lines.slice(0, 40).join("\n");
    const user = `File: ${filePath}\n\nFirst lines:\n${firstLines}\n`;

    try {
      const summary = await summarizer(system, user);
      cache[filePath] = { hash, summary };
      node.meta = { ...(node.meta ?? {}), summary };
      explained++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[vibeproof:explain] Skipped ${filePath}: ${message}`);
    }
  });

  await saveCache(storeDir, cache);

  return { explained, cached, skipped: false };
}
