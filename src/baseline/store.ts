import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Baseline } from "./types.js";

const BASELINE_FILENAME = "baseline.json";

export async function saveBaseline(
  baseline: Baseline,
  storeDir: string,
): Promise<string> {
  await mkdir(storeDir, { recursive: true });
  const path = join(storeDir, BASELINE_FILENAME);
  const content = JSON.stringify(baseline, null, 2) + "\n";
  await writeFile(path, content, "utf-8");
  return path;
}

export async function loadBaseline(
  storeDir: string,
): Promise<Baseline | null> {
  const path = join(storeDir, BASELINE_FILENAME);
  try {
    const content = await readFile(path, "utf-8");
    return JSON.parse(content) as Baseline;
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") {
      return null;
    }
    throw err;
  }
}
