export interface Snapshot {
  id: string;
  kind: "http" | "function";
  key: Record<string, unknown>;
  value: unknown;
  error?: string;
}

export interface Baseline {
  capturedAt: string;
  snapshots: Snapshot[];
}
