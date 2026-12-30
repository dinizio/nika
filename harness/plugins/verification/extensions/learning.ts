export const CATEGORIES = ["original", "regression", "newCases"] as const;

export type VerifierCategory = (typeof CATEGORIES)[number];

export interface VerifierResultDetail {
  name: string;
  passed: boolean;
  exitCode: number;
  killed: boolean;
  truncated: boolean;
}

export interface PassedResult {
  passed: boolean;
}

export type SuiteResults = Record<VerifierCategory, Record<string, PassedResult>>;

export interface LearningComparison {
  learned: boolean;
  originalFixed: boolean;
  noRegressions: boolean;
  generalization: boolean;
  failures: Record<VerifierCategory, { before: number; after: number }>;
}

export function compareLearning(baseline: SuiteResults, current: SuiteResults): LearningComparison {
  for (const category of CATEGORIES) {
    if (!baseline?.[category] || !current?.[category]) throw new Error(`Missing ${category} results.`);
  }
  const failed = (results: Record<string, PassedResult>): number => Object.values(results).filter(result => !result.passed).length;
  const originalFixed = failed(baseline.original) > 0 && failed(current.original) === 0;
  const noRegressions = failed(baseline.regression) === 0 && failed(current.regression) === 0;
  const generalization = failed(current.newCases) < failed(baseline.newCases);
  return {
    learned: originalFixed && noRegressions && generalization,
    originalFixed,
    noRegressions,
    generalization,
    failures: Object.fromEntries(
      CATEGORIES.map(category => [category, { before: failed(baseline[category]), after: failed(current[category]) }]),
    ) as Record<VerifierCategory, { before: number; after: number }>,
  };
}
