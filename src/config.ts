import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

export interface HttpRequestSpec {
  id?: string;
  method?: string;
  path: string;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface HttpBaselineConfig {
  baseUrl: string;
  requests: HttpRequestSpec[];
}

export interface FunctionCaseSpec {
  module: string;
  export: string;
  cases: unknown[][];
}

export interface BaselineConfig {
  http?: HttpBaselineConfig;
  functions?: FunctionCaseSpec[];
  /** Dot-paths to redact from captured bodies/results before snapshotting (kills volatile-field false diffs). */
  ignore?: string[];
}

export interface VibeproofConfig {
  include: string[];
  exclude: string[];
  storeDir: string;
  baseline?: BaselineConfig;
}

const SOURCE_EXTS = "{ts,tsx,js,jsx,mjs,cjs}";
const COMMON_SRC_DIRS = ["src", "app", "lib", "components", "pages", "server", "packages"];

const DEFAULT_EXCLUDE = [
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  "coverage",
  ".vibeproof",
];

// Auto-detect where the source lives so vibeproof works on any project
// (Next.js, React, monorepos, plain Node) without manual config.
async function autoDetectInclude(cwd: string): Promise<string[]> {
  const present: string[] = [];
  for (const dir of COMMON_SRC_DIRS) {
    try {
      const st = await stat(join(cwd, dir));
      if (st.isDirectory()) present.push(dir);
    } catch {
      // not present; ignore
    }
  }
  if (present.length > 0) {
    return present.map((d) => `${d}/**/*.${SOURCE_EXTS}`);
  }
  // Fallback: scan the whole project (excludes still apply)
  return [`**/*.${SOURCE_EXTS}`];
}

export async function loadConfig(cwd: string): Promise<VibeproofConfig> {
  const configPath = join(cwd, "vibeproof.config.json");

  let fileConfig: Partial<VibeproofConfig> = {};
  try {
    const raw = await readFile(configPath, "utf-8");
    fileConfig = JSON.parse(raw) as Partial<VibeproofConfig>;
  } catch (err) {
    if (
      err instanceof Error &&
      "code" in err &&
      (err as { code: string }).code !== "ENOENT"
    ) {
      throw err;
    }
    // File not found: fall back to auto-detected defaults
  }

  return {
    include: fileConfig.include ?? (await autoDetectInclude(cwd)),
    exclude: fileConfig.exclude ?? DEFAULT_EXCLUDE,
    storeDir: fileConfig.storeDir ?? ".vibeproof",
    baseline: fileConfig.baseline,
  };
}