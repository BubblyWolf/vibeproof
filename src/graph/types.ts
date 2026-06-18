export type NodeKind = "file" | "function" | "route";

export interface RiskScore {
  score: number;
  level: "low" | "medium" | "high";
  reasons: string[];
}

export interface NodeMeta {
  risk?: RiskScore;
  path?: string;
  method?: string;
  complexity?: number;
  [key: string]: unknown;
}

export interface GraphNode {
  id: string;
  kind: NodeKind;
  name: string;
  file: string;
  line?: number;
  loc?: number;
  exported?: boolean;
  meta?: NodeMeta;
}

export type EdgeKind = "imports" | "calls" | "defines" | "handles";

export interface GraphEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  meta?: Record<string, unknown>;
}

export interface CodeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  generatedAt?: string;
  root?: string;
}

export interface ParsedFile {
  file: string;
  loc: number;
  imports: { source: string; line: number }[];
  functions: {
    name: string;
    line: number;
    exported: boolean;
    loc: number;
    complexity: number;
    calls: string[];
  }[];
  routes: { method: string; path: string; line: number }[];
}