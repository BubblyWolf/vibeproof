import { pathToFileURL } from "node:url";
import { isAbsolute, resolve } from "node:path";
import type { FunctionCaseSpec } from "../config.js";
import type { Snapshot } from "./types.js";
import { redact } from "./normalize.js";

export async function captureFunctions(
  specs: FunctionCaseSpec[],
  root: string,
  ignore: string[],
): Promise<Snapshot[]> {
  const snapshots: Snapshot[] = [];

  for (const spec of specs) {
    try {
      const moduleSnapshots = await captureOneSpec(spec, root, ignore);
      snapshots.push(...moduleSnapshots);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`vibeproof: failed to load module ${spec.module}: ${message}`);
      snapshots.push({
        id: `${spec.module}:${spec.export}`,
        kind: "function",
        key: { module: spec.module, export: spec.export },
        value: null,
        error: message,
      });
    }
  }

  return snapshots;
}

async function captureOneSpec(
  spec: FunctionCaseSpec,
  root: string,
  ignore: string[],
): Promise<Snapshot[]> {
  const modulePath = isAbsolute(spec.module)
    ? spec.module
    : resolve(root, spec.module);

  const fileUrl = pathToFileURL(modulePath).toString();

  // Dynamic import with cache bust for potential re-runs
  const module = await import(fileUrl + "?t=" + Date.now());

  const fn = module[spec.export];
  if (typeof fn !== "function") {
    const message = `export "${spec.export}" from ${spec.module} is not a function`;
    console.warn(`vibeproof: ${message}`);
    return [{
      id: `${spec.module}:${spec.export}`,
      kind: "function",
      key: { module: spec.module, export: spec.export },
      value: null,
      error: message,
    }];
  }

  const snapshots: Snapshot[] = [];

  for (let i = 0; i < spec.cases.length; i++) {
    const args = spec.cases[i];
    const id = `${spec.module}:${spec.export}#${i}`;

    try {
      const result = await fn(...args);
      snapshots.push({
        id,
        kind: "function",
        key: { module: spec.module, export: spec.export, args },
        value: redact(result, ignore),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      snapshots.push({
        id,
        kind: "function",
        key: { module: spec.module, export: spec.export, args },
        value: null,
        error: message,
      });
    }
  }

  return snapshots;
}
