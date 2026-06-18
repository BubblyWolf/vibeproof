import { join } from "node:path";
import type { VibeproofConfig } from "../config.js";
import { captureBaseline } from "../baseline/capture.js";
import { loadBaseline } from "../baseline/store.js";
import type { Baseline } from "../baseline/types.js";
import { buildGraph } from "../graph/build.js";
import type { CodeGraph } from "../graph/types.js";
import { diffSnapshots } from "./diff.js";
import { blastRadius, resolveModuleToFile } from "./blast.js";
import type { GuardResult, SnapshotChange } from "./types.js";

export async function runGuard(
  root: string,
  config: VibeproofConfig
): Promise<GuardResult> {
  const storeDir = join(root, config.storeDir);

  const stored = await loadBaseline(storeDir);
  if (stored === null) {
    throw new Error(
      "No baseline found. Run `vibeproof baseline` first to capture current behavior."
    );
  }

  const current = await captureBaseline(root, config.baseline);

  const { changes, unchanged } = diffSnapshots(stored, current);

  const graph = await buildGraph(root, config);

  const changedFilesSet = new Set<string>();

  for (const change of changes) {
    if (change.kind === "changed" || change.kind === "removed") {
      const moduleKey = change.key?.module;
      if (typeof moduleKey === "string") {
        const resolved = resolveModuleToFile(moduleKey, graph);
        if (resolved !== null) {
          changedFilesSet.add(resolved);
        }
      }
    }
  }

  const changedFiles = Array.from(changedFilesSet);
  const blast = blastRadius(graph, changedFiles);

  const ok = changes.length === 0;

  return {
    ok,
    changes,
    unchanged,
    blast,
  };
}
