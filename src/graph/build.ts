import { readFile } from "node:fs/promises";
import { join, dirname, basename, extname, posix } from "node:path";
import { discoverFiles } from "./discover.js";
import { parseFile } from "./parse.js";
import { scoreFile } from "./risk.js";
import type { GraphNode, GraphEdge, CodeGraph, ParsedFile } from "./types.js";
import { NodeKind, EdgeKind } from "./types.js";

const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.js"];

function resolveImportToFileId(
  source: string,
  fromFile: string,
  knownFiles: Set<string>
): string | null {
  if (!source.startsWith(".")) {
    return null;
  }

  const fromDir = posix.dirname(fromFile);
  const basePath = posix.join(fromDir, source);

  // Strip a trailing module extension so we can remap (ESM specifiers use ".js"
  // while the real source files are usually ".ts"/".tsx").
  const stem = basePath.replace(/\.(js|jsx|mjs|cjs|ts|tsx|mts|cts)$/, "");

  const candidates: string[] = [
    basePath, // exact (covers cases where the file truly has that extension)
    ...EXTENSIONS.map((ext) =>
      ext.startsWith("/") ? stem + ext : stem + ext
    ),
  ];

  const uniqueCandidates = [...new Set(candidates)];
  for (const candidate of uniqueCandidates) {
    if (knownFiles.has(candidate)) {
      return candidate;
    }
  }

  return null;
}

function hasTestFile(fileId: string, knownFiles: Set<string>): boolean {
  // Check if this file itself is a test file
  if (fileId.includes(".test.") || fileId.includes(".spec.")) {
    return true;
  }

  // Check for sibling test files
  const dir = dirname(fileId);
  const base = basename(fileId, extname(fileId));
  const testPatterns = [
    `${dir}/${base}.test.ts`,
    `${dir}/${base}.test.tsx`,
    `${dir}/${base}.test.js`,
    `${dir}/${base}.test.jsx`,
    `${dir}/${base}.spec.ts`,
    `${dir}/${base}.spec.tsx`,
    `${dir}/${base}.spec.js`,
    `${dir}/${base}.spec.jsx`,
  ];

  // Check __tests__ directory patterns
  const testDirPatterns = [
    `${dir}/__tests__/${base}.test.ts`,
    `${dir}/__tests__/${base}.test.tsx`,
    `${dir}/__tests__/${base}.test.js`,
    `${dir}/__tests__/${base}.test.jsx`,
    `${dir}/__tests__/${base}.spec.ts`,
    `${dir}/__tests__/${base}.spec.tsx`,
    `${dir}/__tests__/${base}.spec.js`,
    `${dir}/__tests__/${base}.spec.jsx`,
    `${dir}/__tests__/${base}.ts`,
    `${dir}/__tests__/${base}.tsx`,
    `${dir}/__tests__/${base}.js`,
    `${dir}/__tests__/${base}.jsx`,
  ];

  for (const pattern of [...testPatterns, ...testDirPatterns]) {
    if (knownFiles.has(pattern)) {
      return true;
    }
  }

  return false;
}

export async function buildGraph(
  root: string,
  config: { include: string[]; exclude: string[] }
): Promise<CodeGraph> {
  const relFiles = await discoverFiles(root, config.include, config.exclude);
  const knownFiles = new Set(relFiles);

  const parsedFiles: Map<string, ParsedFile> = new Map();
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  // Parse all files
  for (const rel of relFiles) {
    try {
      const absPath = join(root, rel);
      const source = await readFile(absPath, "utf-8");
      const parsed = parseFile(absPath, rel, source);
      parsedFiles.set(rel, parsed);
    } catch (err) {
      console.warn(`Warning: failed to read/parse ${rel}: ${err}`);
    }
  }

  // Create file nodes
  const fileNodeMap = new Map<string, GraphNode>();
  for (const [rel, parsed] of parsedFiles) {
    const fileNode: GraphNode = {
      id: rel,
      kind: "file" as NodeKind,
      name: basename(rel),
      file: rel,
      loc: parsed.loc,
      meta: {},
    };
    fileNodeMap.set(rel, fileNode);
    nodes.push(fileNode);
  }

  // Create function nodes and defines edges
  const functionNodeMap = new Map<string, GraphNode>();
  for (const [rel, parsed] of parsedFiles) {
    const fileNode = fileNodeMap.get(rel)!;
    for (const fn of parsed.functions) {
      const fnId = `${rel}#${fn.name}`;
      const fnNode: GraphNode = {
        id: fnId,
        kind: "function" as NodeKind,
        name: fn.name,
        file: rel,
        line: fn.line,
        loc: fn.loc,
        exported: fn.exported,
        meta: { complexity: fn.complexity },
      };
      functionNodeMap.set(fnId, fnNode);
      nodes.push(fnNode);

      edges.push({
        from: fileNode.id,
        to: fnId,
        kind: "defines" as EdgeKind,
      });
    }
  }

  // Create route nodes and handles edges
  for (const [rel, parsed] of parsedFiles) {
    const fileNode = fileNodeMap.get(rel)!;
    for (const route of parsed.routes) {
      const routeId = `route:${route.method} ${route.path}`;
      const routeNode: GraphNode = {
        id: routeId,
        kind: "route" as NodeKind,
        name: `${route.method} ${route.path}`,
        file: rel,
        line: route.line,
        meta: { method: route.method, path: route.path },
      };
      nodes.push(routeNode);

      edges.push({
        from: routeId,
        to: fileNode.id,
        kind: "handles" as EdgeKind,
      });
    }
  }

  // Resolve imports
  const importsFromFile = new Map<string, Set<string>>(); // file -> set of files it imports
  for (const [rel, parsed] of parsedFiles) {
    const importedFiles = new Set<string>();
    for (const imp of parsed.imports) {
      const resolved = resolveImportToFileId(imp.source, rel, knownFiles);
      if (resolved) {
        edges.push({
          from: rel,
          to: resolved,
          kind: "imports" as EdgeKind,
          meta: { source: imp.source, line: imp.line },
        });
        importedFiles.add(resolved);
      }
    }
    importsFromFile.set(rel, importedFiles);
  }

  // Build exported function name -> node id map (first match wins, skip duplicates)
  const exportedNameToId = new Map<string, string>();
  const seenNames = new Set<string>();
  for (const [id, node] of functionNodeMap) {
    if (node.exported) {
      if (seenNames.has(node.name)) {
        // Skip duplicate names to avoid ambiguity
        exportedNameToId.delete(node.name);
      } else {
        seenNames.add(node.name);
        exportedNameToId.set(node.name, id);
      }
    }
  }

  // Best-effort calls edges
  for (const [rel, parsed] of parsedFiles) {
    const fileNode = fileNodeMap.get(rel)!;
    const importedFileSet = importsFromFile.get(rel) ?? new Set<string>();
    const importedFileIds = [rel, ...importedFileSet]; // same file + imported files

    for (const fn of parsed.functions) {
      const fnId = `${rel}#${fn.name}`;
      const fnNode = functionNodeMap.get(fnId);
      if (!fnNode) continue;

      for (const callName of fn.calls) {
        const targetId = exportedNameToId.get(callName);
        if (!targetId) continue;

        const targetNode = functionNodeMap.get(targetId);
        if (!targetNode) continue;

        // Only add edge if target is in same file or in an imported file
        const targetFile = targetNode.file;
        if (importedFileIds.includes(targetFile)) {
          edges.push({
            from: fnId,
            to: targetId,
            kind: "calls" as EdgeKind,
            meta: { callName },
          });
        }
      }
    }
  }

  // Compute risk scores for file nodes
  for (const [rel, fileNode] of fileNodeMap) {
    const parsed = parsedFiles.get(rel)!;

    const fanIn = edges.filter(
      (e) => e.kind === "imports" && e.to === rel
    ).length;
    const fanOut = edges.filter(
      (e) => e.kind === "imports" && e.from === rel
    ).length;

    const complexities = parsed.functions.map((f) => f.complexity);
    const maxComplexity = complexities.length > 0 ? Math.max(...complexities) : 0;

    const hasTest = hasTestFile(rel, knownFiles);

    const risk = scoreFile({
      loc: parsed.loc,
      maxComplexity,
      fanIn,
      fanOut,
      hasTest,
      functionCount: parsed.functions.length,
    });

    fileNode.meta = {
      ...fileNode.meta,
      risk,
    };
  }

  const graph: CodeGraph = {
    nodes,
    edges,
    generatedAt: new Date().toISOString(),
    root,
  };

  return graph;
}
