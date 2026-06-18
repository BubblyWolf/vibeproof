import { loadConfig } from "../config.js";
import { runGuard } from "../guard/guard.js";
import type { GuardResult, SnapshotChange } from "../guard/types.js";

export interface GuardOptions {
  [key: string]: unknown;
}

function compactJson(value: unknown, maxLength: number = 120): string {
  const str = JSON.stringify(value);
  if (str.length <= maxLength) {
    return str;
  }
  return str.slice(0, maxLength - 3) + "...";
}

function formatChange(change: SnapshotChange): string {
  switch (change.kind) {
    case "changed": {
      const before = compactJson(change.before);
      const after = compactJson(change.after);
      return `~ ${change.id}\n    ${before} -> ${after}`;
    }
    case "added":
      return `+ ${change.id} (new behavior)`;
    case "removed":
      return `- ${change.id} (behavior gone)`;
    default:
      // Exhaustive check for future-proofing
      const _exhaustive: never = change.kind;
      return String(_exhaustive);
  }
}

export async function guardCommand(
  path = ".",
  _opts: GuardOptions = {}
): Promise<void> {
  const config = await loadConfig(path);
  const result = await runGuard(path, config);

  if (result.ok) {
    console.log(
      `\x1b[32mOK\x1b[0m — No behavior changes — ${result.unchanged} snapshot(s) match the baseline.`
    );
    return;
  }

  console.log("Behavior changes detected:");

  for (const change of result.changes) {
    console.log(formatChange(change));
  }

  if (result.blast.changedFiles.length > 0) {
    console.log(
      `\nChanged files:\n  ${result.blast.changedFiles.join("\n  ")}`
    );

    const affected =
      result.blast.affectedFiles.length > 0
        ? result.blast.affectedFiles.join("\n  ")
        : "(none)";
    console.log(
      `\nPotentially affected (depend on the above):\n  ${affected}`
    );
  }

  const summary = `\n${result.changes.length} change(s), ${result.unchanged} unchanged.`;
  console.log(summary);

  process.exitCode = 1;
}
