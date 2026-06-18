import type { RiskScore } from "./types.js";
export type { RiskScore };

export function scoreFile(input: {
  loc: number;
  maxComplexity: number;
  fanIn: number;
  fanOut: number;
  hasTest: boolean;
  functionCount: number;
}): RiskScore {
  let score = 0;
  const reasons: string[] = [];

  if (input.loc > 300) {
    score += 15;
    reasons.push(`Large file (${input.loc} lines)`);
  }

  if (input.maxComplexity > 10) {
    score += 20;
    reasons.push(`High complexity (${input.maxComplexity})`);
  }

  if (input.fanIn > 8) {
    score += 15;
    reasons.push(`High fan-in (${input.fanIn} dependents)`);
  }

  if (input.fanOut > 12) {
    score += 15;
    reasons.push(`High fan-out (${input.fanOut} dependencies)`);
  }

  if (!input.hasTest) {
    score += 25;
    reasons.push("No test coverage found");
  }

  if (input.functionCount > 15) {
    score += 10;
    reasons.push(`Many functions (${input.functionCount})`);
  }

  score = Math.max(0, Math.min(100, score));

  let level: "low" | "medium" | "high";
  if (score < 34) {
    level = "low";
  } else if (score < 67) {
    level = "medium";
  } else {
    level = "high";
  }

  return { score, level, reasons };
}
