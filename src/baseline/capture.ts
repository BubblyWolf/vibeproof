import type { BaselineConfig } from "../config.js";
import type { Baseline } from "./types.js";
import { captureHttp } from "./http.js";
import { captureFunctions } from "./functions.js";

export async function captureBaseline(
  root: string,
  baseline: BaselineConfig | undefined,
): Promise<Baseline> {
  if (!baseline || (!baseline.http && !baseline.functions)) {
    return {
      capturedAt: new Date().toISOString(),
      snapshots: [],
    };
  }

  const ignore = baseline.ignore ?? [];
  const snapshots: Baseline["snapshots"] = [];

  if (baseline.http) {
    const httpSnapshots = await captureHttp(baseline.http, ignore);
    snapshots.push(...httpSnapshots);
  }

  if (baseline.functions) {
    const functionSnapshots = await captureFunctions(baseline.functions, root, ignore);
    snapshots.push(...functionSnapshots);
  }

  return {
    capturedAt: new Date().toISOString(),
    snapshots,
  };
}
