import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { tmpdir } from "node:os";
import { mkdtemp, writeFile, rm, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig, type VibeproofConfig } from "./config.js";

describe("loadConfig", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "vibeproof-test-"));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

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

  it("falls back to scanning the whole project when no src dirs and no config", async () => {
    const config = await loadConfig(tempDir);
    expect(config.include).toEqual(["**/*.{ts,tsx,js,jsx,mjs,cjs}"]);
    expect(config.exclude).toEqual(DEFAULT_EXCLUDE);
    expect(config.storeDir).toBe(".vibeproof");
  });

  it("auto-detects a src/ directory when present", async () => {
    await mkdir(join(tempDir, "src"));
    const config = await loadConfig(tempDir);
    expect(config.include).toContain("src/**/*.{ts,tsx,js,jsx,mjs,cjs}");
  });

  it("merges a provided partial config", async () => {
    const partialConfig = {
      storeDir: "custom-store",
      include: ["lib/**/*.ts"],
    };

    await writeFile(
      join(tempDir, "vibeproof.config.json"),
      JSON.stringify(partialConfig),
      "utf-8"
    );

    const config = await loadConfig(tempDir);
    expect(config.include).toEqual(["lib/**/*.ts"]);
    expect(config.exclude).toEqual(DEFAULT_EXCLUDE);
    expect(config.storeDir).toBe("custom-store");
  });
});