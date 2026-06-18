import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, readFile, access, constants } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initCommand, vibeproofBadgeMarkdown, type InitOptions } from "./init.js";

async function createTempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "vibeproof-init-test-"));
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

describe("initCommand", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await createTempDir();
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("creates vibeproof.config.json with valid include array", async () => {
    // No .git directory — hook step should be skipped without throwing
    await initCommand(tempDir, {});

    const configPath = join(tempDir, "vibeproof.config.json");
    const configExists = await fileExists(configPath);
    expect(configExists).toBe(true);

    const configContent = await readFile(configPath, "utf-8");
    const config = JSON.parse(configContent) as Record<string, unknown>;

    expect(config).toHaveProperty("include");
    expect(Array.isArray(config.include)).toBe(true);
    expect(config.include).toContain("src/**/*.{ts,js,tsx,jsx}");
    expect(config).toHaveProperty("exclude");
    expect(config).toHaveProperty("storeDir");
    expect(config).toHaveProperty("baseline");
  });

  it("skips config creation when file exists and force is false", async () => {
    const configPath = join(tempDir, "vibeproof.config.json");
    const existingContent = JSON.stringify({ custom: true });
    await writeFile(configPath, existingContent, "utf-8");

    await initCommand(tempDir, {});

    const currentContent = await readFile(configPath, "utf-8");
    expect(currentContent).toBe(existingContent);
  });

  it("overwrites config when force is true", async () => {
    const configPath = join(tempDir, "vibeproof.config.json");
    const existingContent = JSON.stringify({ custom: true });
    await writeFile(configPath, existingContent, "utf-8");

    await initCommand(tempDir, { force: true });

    const currentContent = await readFile(configPath, "utf-8");
    const config = JSON.parse(currentContent) as Record<string, unknown>;
    expect(config).toHaveProperty("include");
    expect(config).not.toHaveProperty("custom");
  });

  it("installs git hook when .git directory exists", async () => {
    const gitDir = join(tempDir, ".git");
    const hooksDir = join(gitDir, "hooks");
    await mkDir(hooksDir, { recursive: true });

    await initCommand(tempDir, {});

    const hookPath = join(hooksDir, "pre-commit");
    const hookExists = await fileExists(hookPath);
    expect(hookExists).toBe(true);

    const hookContent = await readFile(hookPath, "utf-8");
    expect(hookContent).toContain("vibeproof");
    expect(hookContent).toContain("npx vibeproof guard");
  });

  it("backs up existing non-vibeproof hook", async () => {
    const gitDir = join(tempDir, ".git");
    const hooksDir = join(gitDir, "hooks");
    await mkDir(hooksDir, { recursive: true });

    const hookPath = join(hooksDir, "pre-commit");
    const originalHook = "#!/bin/sh\necho 'original hook'";
    await writeFile(hookPath, originalHook, "utf-8");

    await initCommand(tempDir, {});

    const backupPath = join(hooksDir, "pre-commit.backup");
    const backupExists = await fileExists(backupPath);
    expect(backupExists).toBe(true);

    const backupContent = await readFile(backupPath, "utf-8");
    expect(backupContent).toBe(originalHook);

    const newHookContent = await readFile(hookPath, "utf-8");
    expect(newHookContent).toContain("vibeproof");
  });

  it("skips hook installation when .git does not exist", async () => {
    // No .git directory created — should not throw
    await expect(initCommand(tempDir, {})).resolves.toBeUndefined();

    const hookPath = join(tempDir, ".git", "hooks", "pre-commit");
    const hookExists = await fileExists(hookPath);
    expect(hookExists).toBe(false);
  });

  it("skips hook when vibeproof hook already installed", async () => {
    const gitDir = join(tempDir, ".git");
    const hooksDir = join(gitDir, "hooks");
    await mkDir(hooksDir, { recursive: true });

    const hookPath = join(hooksDir, "pre-commit");
    const existingVibeproofHook = "#!/bin/sh\n# vibeproof\nnpx vibeproof guard";
    await writeFile(hookPath, existingVibeproofHook, "utf-8");

    await initCommand(tempDir, {});

    const currentContent = await readFile(hookPath, "utf-8");
    expect(currentContent).toBe(existingVibeproofHook);
  });
});

describe("vibeproofBadgeMarkdown", () => {
  it("returns a string containing 'vibeproofed'", () => {
    const badge = vibeproofBadgeMarkdown();
    expect(typeof badge).toBe("string");
    expect(badge).toContain("vibeproofed");
    expect(badge).toContain("https://img.shields.io");
    expect(badge).toContain("https://github.com/BubblyWolf/vibeproof");
  });
});

// Helper imports for tests that need them
import { writeFile, mkdir as mkDir } from "node:fs/promises";