import type { Baseline, Snapshot } from "../baseline/types.js";
import { stableStringify } from "../baseline/normalize.js";
import type { SnapshotChange } from "./types.js";

export function diffSnapshots(
  base: Baseline,
  current: Baseline
): { changes: SnapshotChange[]; unchanged: number } {
  const baseMap = new Map<string, Snapshot>();
  for (const snapshot of base.snapshots) {
    baseMap.set(snapshot.id, snapshot);
  }

  const currentMap = new Map<string, Snapshot>();
  for (const snapshot of current.snapshots) {
    currentMap.set(snapshot.id, snapshot);
  }

  const allIds = new Set<string>([...baseMap.keys(), ...currentMap.keys()]);
  const sortedIds = Array.from(allIds).sort();

  const changes: SnapshotChange[] = [];
  let unchanged = 0;

  for (const id of sortedIds) {
    const baseSnapshot = baseMap.get(id);
    const currentSnapshot = currentMap.get(id);

    if (baseSnapshot && currentSnapshot) {
      // Present in both - compare
      const baseStr = stableStringify({
        value: baseSnapshot.value,
        error: baseSnapshot.error,
      });
      const currentStr = stableStringify({
        value: currentSnapshot.value,
        error: currentSnapshot.error,
      });

      if (baseStr !== currentStr) {
        changes.push({
          id,
          kind: "changed",
          key: currentSnapshot.key,
          before: baseSnapshot.value,
          after: currentSnapshot.value,
        });
      } else {
        unchanged++;
      }
    } else if (baseSnapshot && !currentSnapshot) {
      // Only in base - removed
      changes.push({
        id,
        kind: "removed",
        key: baseSnapshot.key,
        before: baseSnapshot.value,
      });
    } else if (!baseSnapshot && currentSnapshot) {
      // Only in current - added
      changes.push({
        id,
        kind: "added",
        key: currentSnapshot.key,
        after: currentSnapshot.value,
      });
    }
  }

  return { changes, unchanged };
}
