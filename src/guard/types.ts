export type ChangeKind = "added" | "removed" | "changed";

export interface SnapshotChange {
  id: string;
  kind: ChangeKind;
  key?: Record<string, unknown>;
  before?: unknown;
  after?: unknown;
}

export interface BlastRadius {
  changedFiles: string[];
  affectedFiles: string[];
}

export interface GuardResult {
  ok: boolean;
  changes: SnapshotChange[];
  unchanged: number;
  blast: BlastRadius;
}
