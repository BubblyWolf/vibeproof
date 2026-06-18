#!/usr/bin/env node

import { Command } from "commander";
import { mapCommand } from "./commands/map.js";
import { baselineCommand } from "./commands/baseline.js";
import { guardCommand } from "./commands/guard.js";
import { contextCommand } from "./commands/context.js";
import { initCommand } from "./commands/init.js";

const VERSION = "0.1.0";

async function main() {
  const program = new Command("vibeproof")
    .version(VERSION)
    .description("Understand your vibe-coded app, and get told the moment AI breaks it.");

  program
    .command("init [path]")
    .description("Set up vibeproof: starter config + git pre-commit hook")
    .option("--force", "Overwrite existing config/hook")
    .action(async (path: string | undefined, options: Record<string, unknown>) => {
      try {
        await initCommand(path ?? ".", options);
      } catch (err) {
        console.error("Error:", err instanceof Error ? err.message : String(err));
        process.exit(1);
      }
    });

  program
    .command("map [path]")
    .description("Build a knowledge graph and understanding map of the codebase")
    .option("--export <file>", "Export the graph to a JSON file")
    .option("--graph", "Force the interactive HTML graph even for large projects")
    .option("--explain", "Add plain-English file summaries (needs an LLM key)")
    .action(async (path: string | undefined, options: Record<string, unknown>) => {
      try {
        await mapCommand(path ?? ".", options);
      } catch (err) {
        console.error("Error:", err instanceof Error ? err.message : String(err));
        process.exit(1);
      }
    });

  program
    .command("baseline [path]")
    .description("Capture the app's current behavior as snapshots")
    .action(async (path: string | undefined, options: Record<string, unknown>) => {
      try {
        await baselineCommand(path ?? ".", options);
      } catch (err) {
        console.error("Error:", err instanceof Error ? err.message : String(err));
        process.exit(1);
      }
    });

  program
    .command("guard [path]")
    .description("Detect what behavior an AI change broke (+ blast radius)")
    .action(async (path: string | undefined, options: Record<string, unknown>) => {
      try {
        await guardCommand(path ?? ".", options);
      } catch (err) {
        console.error("Error:", err instanceof Error ? err.message : String(err));
        process.exit(1);
      }
    });

  program
    .command("context <query>")
    .description("Produce a token-budgeted context pack for your AI tool")
    .option("--budget <tokens>", "Token budget for the context pack")
    .action(async (query: string, options: Record<string, unknown>) => {
      try {
        await contextCommand(query, options);
      } catch (err) {
        console.error("Error:", err instanceof Error ? err.message : String(err));
        process.exit(1);
      }
    });

  await program.parseAsync(process.argv);
}

main().catch((err) => {
  console.error("Fatal error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});