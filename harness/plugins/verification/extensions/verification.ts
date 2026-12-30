import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { AgentToolResult, ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { learningDirectory, learningFile, verifierConfigPath, type VerifierMap } from "./config.ts";
import { CATEGORIES, compareLearning, type LearningComparison, type SuiteResults, type VerifierResultDetail } from "./learning.ts";

export { compareLearning, learningDirectory, learningFile, verifierConfigPath };
export type { VerifierConfig, VerifierMap } from "./config.ts";
export type { LearningComparison, SuiteResults } from "./learning.ts";

const MAX_OUTPUT = 16000;
const DEFAULT_CONCURRENCY = 16;

function concurrencyLimit(env: NodeJS.ProcessEnv): number {
  const raw = Number.parseInt(env.HARNESS_VERIFIER_CONCURRENCY ?? "", 10);
  if (!Number.isInteger(raw) || raw < 1) return DEFAULT_CONCURRENCY;
  return Math.min(raw, 32);
}

interface VerifierToolResult extends AgentToolResult<VerifierResultDetail> {
  isError: boolean;
}

interface CaseParams {
  lesson: string;
  original: string[];
  regression: string[];
  newCases: string[];
}

function textResult<TDetails>(text: string, details: TDetails): AgentToolResult<TDetails> {
  return { content: [{ type: "text", text }], details };
}

export function registerVerifiers(pi: ExtensionAPI, verifiers: VerifierMap, env: NodeJS.ProcessEnv = process.env): void {
  const names = Object.keys(verifiers);
  if (!names.length) return;

  const runParameters = Type.Object({ name: Type.Enum(names) }, { additionalProperties: false });
  const suiteParameters = Type.Object({
    lesson: Type.String(),
    original: Type.Array(Type.String()),
    regression: Type.Optional(Type.Array(Type.String())),
    newCases: Type.Array(Type.String()),
  }, { additionalProperties: false });

  const runOne = async (name: string, cwd: string, signal: AbortSignal | undefined): Promise<VerifierToolResult> => {
    if (!Object.hasOwn(verifiers, name)) throw new Error(`Unknown verifier: ${name}`);
    if (signal?.aborted) throw new Error("Verifier cancelled.");
    const verifier = verifiers[name];
    const result = await pi.exec(verifier.command, verifier.args, {
      cwd,
      signal,
      timeout: verifier.timeout * 1000,
      maxBuffer: 1024 * 1024,
    });
    if (signal?.aborted) throw new Error("Verifier cancelled.");
    const passed = result.code === 0 && !result.killed && !result.truncated;
    const output = `${result.stdout ?? ""}${result.stderr ? `\n${result.stderr}` : ""}`.slice(0, MAX_OUTPUT);
    return {
      content: [
        {
          type: "text",
          text: `Verifier: ${name}\nStatus: ${passed ? "passed" : "failed or incomplete"}\nExit: ${result.code ?? "unknown"}\n${output}${output.length === MAX_OUTPUT ? "\n[Output truncated.]" : ""}`,
        },
      ],
      details: { name, passed, exitCode: result.code, killed: Boolean(result.killed), truncated: Boolean(result.truncated) },
      isError: !passed,
    };
  };

  const validateCases = (params: CaseParams): void => {
    if (!params || typeof params.lesson !== "string" || !params.lesson.trim() || params.lesson.length > 200) {
      throw new Error("Invalid lesson identifier.");
    }
    for (const category of CATEGORIES) {
      if (!Array.isArray(params[category]) || params[category].some(name => typeof name !== "string" || !Object.hasOwn(verifiers, name))) {
        throw new Error(`Invalid ${category} verifier list.`);
      }
    }
    if (!params.original.length || !params.newCases.length) {
      throw new Error("At least one original and one new-case verifier are required.");
    }
  };

  const runSuite = async (params: CaseParams, ctx: ExtensionContext, signal: AbortSignal | undefined): Promise<SuiteResults> => {
    validateCases(params);
    const ordered: string[] = [];
    for (const category of CATEGORIES) {
      for (const name of new Set(params[category])) if (!ordered.includes(name)) ordered.push(name);
    }
    const serialNames = ordered.filter(name => verifiers[name].parallel !== true);
    const parallelNames = ordered.filter(name => verifiers[name].parallel === true);
    const details = new Map<string, VerifierResultDetail>();
    for (const name of serialNames) details.set(name, (await runOne(name, ctx.cwd, signal)).details);
    const limit = concurrencyLimit(env);
    for (let index = 0; index < parallelNames.length; index += limit) {
      const batch = parallelNames.slice(index, index + limit);
      const settled = await Promise.allSettled(
        batch.map(async name => [name, (await runOne(name, ctx.cwd, signal)).details] as const),
      );
      for (const outcome of settled) {
        if (outcome.status === "rejected") throw outcome.reason;
        details.set(outcome.value[0], outcome.value[1]);
      }
    }
    const results = {} as SuiteResults;
    for (const category of CATEGORIES) {
      results[category] = Object.fromEntries(
        [...new Set(params[category])].map(name => [name, details.get(name) as VerifierResultDetail]),
      );
    }
    return results;
  };

  pi.registerTool<typeof runParameters, VerifierResultDetail>({
    name: "run_verifier",
    label: "Run a configured verifier",
    description: `Run one user-configured verifier with fixed arguments in the current directory. Available: ${names.join(", ")}. A passing check proves only the conditions it actually exercises.`,
    parameters: runParameters,
    async execute(_id, params, signal, _update, ctx) {
      if (!Object.hasOwn(verifiers, params.name)) throw new Error("Unknown verifier.");
      return runOne(params.name, ctx.cwd, signal);
    },
  });

  pi.registerTool<typeof suiteParameters, { file: string; results: SuiteResults }>({
    name: "learning_baseline",
    label: "Record a learning baseline",
    description: "Run configured verifiers and store their before-learning outcomes for a lesson in the active project. Original and new-case verifiers are required; regression verifiers are optional. Results are keyed by project and lesson.",
    parameters: suiteParameters,
    async execute(_id, params, signal, _update, ctx) {
      const current = await runSuite(
        { lesson: params.lesson, original: params.original, regression: params.regression ?? [], newCases: params.newCases },
        ctx,
        signal,
      );
      const file = learningFile(params.lesson, ctx.cwd, env);
      mkdirSync(learningDirectory(env), { recursive: true, mode: 0o700 });
      writeFileSync(
        file,
        JSON.stringify({ version: 1, lesson: params.lesson, cwd: ctx.cwd, recordedAt: new Date().toISOString(), results: current }, null, 2),
        { mode: 0o600 },
      );
      const all = Object.values(current).flatMap(category => Object.values(category));
      const passed = all.filter(result => result.passed).length;
      return textResult(`Recorded baseline for ${params.lesson}: ${passed}/${all.length} verifiers passed.`, { file, results: current });
    },
  });

  pi.registerTool<typeof suiteParameters, LearningComparison>({
    name: "learning_verify",
    label: "Verify a learning improvement",
    description: "Compare configured verifier outcomes with a stored baseline. Requires the original failure to be fixed, no regressions, and fewer failures on new cases. Returns learned only when all three conditions hold.",
    parameters: suiteParameters,
    async execute(_id, params, signal, _update, ctx) {
      const file = learningFile(params.lesson, ctx.cwd, env);
      if (!existsSync(file)) throw new Error("No baseline exists for this lesson. Run learning_baseline first.");
      const baseline = JSON.parse(readFileSync(file, "utf8")) as { version?: unknown; lesson?: unknown; cwd?: unknown; results?: SuiteResults };
      if (baseline.version !== 1 || baseline.lesson !== params.lesson || baseline.cwd !== ctx.cwd) {
        throw new Error("Baseline does not match this project and lesson.");
      }
      const current = await runSuite(
        { lesson: params.lesson, original: params.original, regression: params.regression ?? [], newCases: params.newCases },
        ctx,
        signal,
      );
      const comparison = compareLearning(baseline.results as SuiteResults, current);
      return { ...textResult(JSON.stringify(comparison, null, 2), comparison), isError: !comparison.learned };
    },
  });
}

export default function (pi: ExtensionAPI): void {
  const path = verifierConfigPath();
  if (!existsSync(path)) return;
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) registerVerifiers(pi, parsed as VerifierMap);
  } catch {
    /* An invalid verifier configuration leaves verifier tools disabled. */
  }
}
