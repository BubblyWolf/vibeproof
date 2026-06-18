import ts from "typescript";
import type { ParsedFile } from "./types.js";

const ROUTE_METHODS = new Set([
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "all",
  "use",
]);

function getScriptKind(filePath: string): ts.ScriptKind {
  if (filePath.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (filePath.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (filePath.endsWith(".ts")) return ts.ScriptKind.TS;
  if (filePath.endsWith(".js")) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function getLine(node: ts.Node, sourceFile: ts.SourceFile): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

export function countComplexity(node: ts.Node): number {
  let complexity = 1;
  ts.forEachChild(node, function visit(child): void {
    switch (child.kind) {
      case ts.SyntaxKind.IfStatement:
      case ts.SyntaxKind.ForStatement:
      case ts.SyntaxKind.ForInStatement:
      case ts.SyntaxKind.ForOfStatement:
      case ts.SyntaxKind.WhileStatement:
      case ts.SyntaxKind.DoStatement:
      case ts.SyntaxKind.CatchClause:
      case ts.SyntaxKind.ConditionalExpression:
        complexity++;
        break;
      case ts.SyntaxKind.CaseClause:
        if (!ts.isDefaultClause(child)) {
          complexity++;
        }
        break;
      case ts.SyntaxKind.BinaryExpression: {
        const be = child as ts.BinaryExpression;
        if (
          be.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
          be.operatorToken.kind === ts.SyntaxKind.BarBarToken
        ) {
          complexity++;
        }
        break;
      }
    }
    ts.forEachChild(child, visit);
  });
  return complexity;
}

function extractCalls(body: ts.Node, sourceFile: ts.SourceFile): string[] {
  const calls = new Set<string>();
  ts.forEachChild(body, function visit(node): void {
    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      let name: string | undefined;
      if (ts.isIdentifier(expr)) {
        name = expr.text;
      } else if (ts.isPropertyAccessExpression(expr)) {
        // Get the tail identifier: a.b.c() => "c"
        let current: ts.Expression = expr;
        while (ts.isPropertyAccessExpression(current)) {
          name = current.name.text;
          current = current.expression;
        }
        if (!name && ts.isIdentifier(current)) {
          name = current.text;
        }
      }
      if (name) {
        calls.add(name);
      }
    }
    ts.forEachChild(node, visit);
  });
  return Array.from(calls);
}

function isExported(node: ts.Node, sourceFile: ts.SourceFile): boolean {
  // Direct export modifier
  const modifiers = (node as ts.Node & { modifiers?: ts.NodeArray<ts.ModifierLike> }).modifiers;
  if (modifiers) {
    for (const m of modifiers) {
      if (m.kind === ts.SyntaxKind.ExportKeyword) {
        return true;
      }
    }
  }
  // Check if parent is ExportDeclaration
  if (node.parent && ts.isExportDeclaration(node.parent)) {
    return true;
  }
  // Check if variable statement has export modifier
  if (ts.isVariableStatement(node)) {
    return isExported(node, sourceFile); // modifiers handled above
  }
  // Check if part of exported variable declaration list
  if (ts.isVariableDeclaration(node) && node.parent && ts.isVariableDeclarationList(node.parent)) {
    const stmt = node.parent.parent;
    if (stmt && ts.isVariableStatement(stmt)) {
      return isExported(stmt, sourceFile);
    }
  }
  return false;
}

function nodeIsExported(node: ts.Node, sourceFile: ts.SourceFile): boolean {
  if (ts.isFunctionDeclaration(node) || ts.isVariableStatement(node) || ts.isClassDeclaration(node)) {
    const modifiers = (node as ts.Node & { modifiers?: ts.NodeArray<ts.ModifierLike> }).modifiers;
    if (modifiers) {
      for (const m of modifiers) {
        if (m.kind === ts.SyntaxKind.ExportKeyword) {
          return true;
        }
      }
    }
  }
  if (ts.isVariableDeclaration(node)) {
    const stmt = node.parent?.parent;
    if (stmt && ts.isVariableStatement(stmt)) {
      const modifiers = (stmt as ts.Node & { modifiers?: ts.NodeArray<ts.ModifierLike> }).modifiers;
      if (modifiers) {
        for (const m of modifiers) {
          if (m.kind === ts.SyntaxKind.ExportKeyword) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function getFunctionName(node: ts.Node, sourceFile: ts.SourceFile): string {
  if (ts.isFunctionDeclaration(node) && node.name) {
    return node.name.text;
  }
  if (ts.isMethodDeclaration(node) && node.name) {
    return node.name.getText(sourceFile);
  }
  if (ts.isVariableDeclaration(node) && node.name) {
    if (ts.isIdentifier(node.name)) {
      return node.name.text;
    }
    return node.name.getText(sourceFile);
  }
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    // Try to infer from parent variable declaration
    if (node.parent && ts.isVariableDeclaration(node.parent) && node.parent.name) {
      if (ts.isIdentifier(node.parent.name)) {
        return node.parent.name.text;
      }
      return node.parent.name.getText(sourceFile);
    }
    return "<anonymous>";
  }
  return "<anonymous>";
}

function getNodeLoc(node: ts.Node, sourceFile: ts.SourceFile): number {
  const start = getLine(node, sourceFile);
  const end = sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
  return Math.max(1, end - start + 1);
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function parseFile(absPath: string, relPath: string, source: string): ParsedFile {
  const scriptKind = getScriptKind(absPath);
  const sourceFile = ts.createSourceFile(
    relPath,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );

  const lines = source.split(/\r?\n/);
  const loc = lines.filter((l) => l.trim().length > 0).length;

  const imports: { source: string; line: number }[] = [];
  const functions: {
    name: string;
    line: number;
    exported: boolean;
    loc: number;
    complexity: number;
    calls: string[];
  }[] = [];
  const routes: { method: string; path: string; line: number }[] = [];

  function visit(node: ts.Node): void {
    // Imports
    if (ts.isImportDeclaration(node)) {
      safe(() => {
        const moduleSpecifier = node.moduleSpecifier;
        if (ts.isStringLiteral(moduleSpecifier)) {
          imports.push({
            source: moduleSpecifier.text,
            line: getLine(node, sourceFile),
          });
        }
      }, undefined);
    }

    // require() calls
    if (ts.isCallExpression(node)) {
      safe(() => {
        const expr = node.expression;
        if (ts.isIdentifier(expr) && expr.text === "require") {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteral(arg)) {
            imports.push({
              source: arg.text,
              line: getLine(node, sourceFile),
            });
          }
        }
      }, undefined);
    }

    // Routes
    if (ts.isCallExpression(node)) {
      safe(() => {
        const expr = node.expression;
        if (ts.isPropertyAccessExpression(expr)) {
          const methodName = expr.name.text;
          if (ROUTE_METHODS.has(methodName)) {
            const arg = node.arguments[0];
            if (arg && ts.isStringLiteral(arg) && arg.text.startsWith("/")) {
              routes.push({
                method: methodName.toUpperCase(),
                path: arg.text,
                line: getLine(node, sourceFile),
              });
            }
          }
        }
      }, undefined);
    }

    // Functions
    if (ts.isFunctionDeclaration(node)) {
      safe(() => {
        const body = node.body;
        if (!body) return;
        const name = getFunctionName(node, sourceFile);
        const exported = nodeIsExported(node, sourceFile);
        const line = getLine(node, sourceFile);
        const nodeLoc = getNodeLoc(node, sourceFile);
        const complexity = countComplexity(body);
        const calls = extractCalls(body, sourceFile);
        functions.push({ name, line, exported, loc: nodeLoc, complexity, calls });
      }, undefined);
    }

    if (ts.isVariableStatement(node)) {
      safe(() => {
        for (const decl of node.declarationList.declarations) {
          if (!decl.initializer) continue;
          if (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer)) {
            const body = decl.initializer.body;
            if (!body) continue;
            const name = getFunctionName(decl, sourceFile);
            const exported = nodeIsExported(node, sourceFile);
            const line = getLine(decl, sourceFile);
            const nodeLoc = getNodeLoc(decl, sourceFile);
            const complexity = countComplexity(body);
            const calls = extractCalls(body, sourceFile);
            functions.push({ name, line, exported, loc: nodeLoc, complexity, calls });
          }
        }
      }, undefined);
    }

    // Method declarations in classes/objects
    if (ts.isMethodDeclaration(node)) {
      safe(() => {
        const body = node.body;
        if (!body) return;
        const name = getFunctionName(node, sourceFile);
        const exported = false; // Methods are not directly exported
        const line = getLine(node, sourceFile);
        const nodeLoc = getNodeLoc(node, sourceFile);
        const complexity = countComplexity(body);
        const calls = extractCalls(body, sourceFile);
        functions.push({ name, line, exported, loc: nodeLoc, complexity, calls });
      }, undefined);
    }

    // Arrow functions / function expressions as direct expressions (e.g., export default)
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      safe(() => {
        // Only process if not already handled via VariableDeclaration
        if (node.parent && (ts.isVariableDeclaration(node.parent) || ts.isPropertyAssignment(node.parent))) {
          return;
        }
        const body = node.body;
        if (!body) return;
        const name = getFunctionName(node, sourceFile);
        const exported = node.parent ? nodeIsExported(node.parent, sourceFile) : false;
        const line = getLine(node, sourceFile);
        const nodeLoc = getNodeLoc(node, sourceFile);
        const complexity = countComplexity(body);
        const calls = extractCalls(body, sourceFile);
        functions.push({ name, line, exported, loc: nodeLoc, complexity, calls });
      }, undefined);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return {
    file: relPath,
    loc,
    imports,
    functions,
    routes,
  };
}