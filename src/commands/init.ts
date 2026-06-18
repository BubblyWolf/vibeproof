import { access, mkdir, writeFile, chmod, readFile, constants } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export interface InitOptions {
  force?: boolean;
}

const STARTER_CONFIG = {
  include: ["src/**/*.{ts,js,tsx,jsx}"],
  exclude: ["node_modules/**", "dist/**", "build/**", ".vibeproof/**"],
  storeDir: ".vibeproof",
  baseline: {
    functions: [],
    http: {
      baseUrl: "http://localhost:3000",
      requests: [],
    },
    ignore: [],
  },
};

const HOOK_CONTENT = `#!/bin/sh
# vibeproof: block commits that change captured behavior
npx vibeproof guard || {
  echo "vibeproof: behavior changed (see above). Re-baseline with 'npx vibeproof baseline' if intended, then commit.";
  exit 1;
}
`;

export function vibeproofBadgeMarkdown(): string {
  return "[![vibeproofed](https://img.shields.io/badge/%F0%9F%9B%A1%EF%B8%8F-vibeproofed-3fb950)](https://github.com/BubblyWolf/vibeproof)";
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function isDirectory(dirPath: string): Promise<boolean> {
  try {
    const stat = await (await import("node:fs/promises")).stat(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

async function readFileUtf8(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf-8");
  } catch {
    return null;
  }
}

export async function initCommand(path = ".", opts: InitOptions = {}): Promise<void> {
  const resolvedPath = resolvePath(path);

  console.log(`🛡️  Initializing vibeproof in ${resolvedPath}...\n`);

  // Step 1: Write starter config
  await setupConfig(resolvedPath, opts.force);

  // Step 2: Install git pre-commit hook
  await setupGitHook(resolvedPath, opts.force);

  // Step 3: Print next steps
  printNextSteps();
}

function resolvePath(inputPath: string): string {
  if (inputPath === ".") {
    return process.cwd();
  }
  return inputPath;
}

async function setupConfig(projectPath: string, force?: boolean): Promise<void> {
  const configPath = join(projectPath, "vibeproof.config.json");

  const configExists = await fileExists(configPath);

  if (configExists && !force) {
    console.log("  ⏭️  vibeproof.config.json already exists (use --force to overwrite)");
    return;
  }

  if (configExists && force) {
    console.log("  📝 Overwriting existing vibeproof.config.json (--force)");
  } else {
    console.log("  📝 Creating vibeproof.config.json");
  }

  const configJson = JSON.stringify(STARTER_CONFIG, null, 2) + "\n";
  await writeFile(configPath, configJson, "utf-8");
  console.log("  ✅ Config written");
}

async function setupGitHook(projectPath: string, force?: boolean): Promise<void> {
  const gitDir = join(projectPath, ".git");

  const gitExists = await isDirectory(gitDir);

  if (!gitExists) {
    console.log("\n  ⚠️  Not a git repo — skipping hook install");
    return;
  }

  const hooksDir = join(gitDir, "hooks");
  const hookPath = join(hooksDir, "pre-commit");

  // Ensure hooks directory exists
  await mkdir(hooksDir, { recursive: true });

  const hookExists = await fileExists(hookPath);

  if (!hookExists) {
    console.log("\n  📝 Installing git pre-commit hook");
    await writeFile(hookPath, HOOK_CONTENT, "utf-8");
    await chmod(hookPath, 0o755);
    console.log("  ✅ Hook installed at .git/hooks/pre-commit");
    return;
  }

  // Hook exists — check if it's already ours
  const existingContent = await readFileUtf8(hookPath);

  if (existingContent === null) {
    console.log("\n  ⚠️  Could not read existing pre-commit hook — skipping");
    return;
  }

  const hasVibeproof = existingContent.includes("vibeproof");

  if (hasVibeproof) {
    console.log("\n  ⏭️  vibeproof pre-commit hook already installed");
    return;
  }

  if (!force) {
    // Back up existing hook and install ours
    const backupPath = join(hooksDir, "pre-commit.backup");
    console.log("\n  📦 Existing pre-commit hook found — backing up to pre-commit.backup");
    await writeFile(backupPath, existingContent, "utf-8");
    console.log("  📝 Installing vibeproof pre-commit hook");
    await writeFile(hookPath, HOOK_CONTENT, "utf-8");
    await chmod(hookPath, 0o755);
    console.log("  ✅ Hook installed (original backed up to pre-commit.backup)");
    return;
  }

  // Force overwrite
  console.log("\n  📝 Overwriting existing pre-commit hook (--force)");
  await writeFile(hookPath, HOOK_CONTENT, "utf-8");
  await chmod(hookPath, 0o755);
  console.log("  ✅ Hook installed");
}

function printNextSteps(): void {
  const badge = vibeproofBadgeMarkdown();

  console.log(`
🎯 Next steps:

  1. Capture your project's current behavior:
     $ npx vibeproof baseline

  2. Commit the generated baseline:
     $ git add .vibeproof/baseline.json
     $ git commit -m "chore: add vibeproof baseline"

  3. The pre-commit hook will now run automatically on every commit.
     If behavior changes, guard will fail and remind you to re-baseline.

📛 Add this badge to your README.md:

  ${badge}
`);
}