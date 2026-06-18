import { join } from "node:path";
import { loadConfig } from "../config.js";
import { captureBaseline } from "../baseline/capture.js";
import { saveBaseline } from "../baseline/store.js";

export interface BaselineOptions {
  [key: string]: unknown;
}

export async function baselineCommand(
  path = ".",
  _opts: BaselineOptions = {},
): Promise<void> {
  const config = await loadConfig(path);
  const baseline = await captureBaseline(path, config.baseline);
  const storePath = await saveBaseline(baseline, join(path, config.storeDir));

  if (!config.baseline || (!config.baseline.http && !config.baseline.functions)) {
    console.log("No baseline configured. To capture behavior snapshots, add to vibeproof.config.json:");
    console.log("");
    console.log('  "baseline": {');
    console.log('    "http": {');
    console.log('      "baseUrl": "http://localhost:3000",');
    console.log('      "requests": [');
    console.log('        { "method": "GET", "path": "/health" },');
    console.log('        { "method": "POST", "path": "/api/users", "body": { "name": "test" } }');
    console.log("      ]");
    console.log("    },");
    console.log('    "functions": [');
    console.log('      { "module": "./src/math.js", "export": "add", "cases": [[1, 2], [3, 4]] }');
    console.log("    ]");
    console.log("  }");
    console.log("");
    console.log(`Baseline stored anyway at: ${storePath}`);
    return;
  }

  const total = baseline.snapshots.length;
  const httpCount = baseline.snapshots.filter((s) => s.kind === "http").length;
  const functionCount = baseline.snapshots.filter((s) => s.kind === "function").length;
  const errorCount = baseline.snapshots.filter((s) => s.error !== undefined).length;

  console.log(`Captured ${total} snapshot(s): ${httpCount} HTTP, ${functionCount} function(s)`);
  if (errorCount > 0) {
    console.log(`  ${errorCount} snapshot(s) had errors`);
  }
  console.log(`Stored at: ${storePath}`);
}
