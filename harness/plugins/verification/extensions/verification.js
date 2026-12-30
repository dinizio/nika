import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const MAX_OUTPUT = 16000;
const DEFAULT_CONCURRENCY = 16;

function concurrencyLimit(env) {
  const raw = Number.parseInt(env.HARNESS_VERIFIER_CONCURRENCY ?? "", 10);
  if (!Number.isInteger(raw) || raw < 1) return DEFAULT_CONCURRENCY;
  return Math.min(raw, 32);
}

export function verifierConfigPath(env = process.env) {
  const base = env.XDG_CONFIG_HOME?.startsWith("/") ? env.XDG_CONFIG_HOME : join(homedir(), ".config");
  return join(base, "harness", "verifiers.json");
}

export function learningDirectory(env = process.env) {
  const base = env.XDG_STATE_HOME?.startsWith("/") ? env.XDG_STATE_HOME : join(homedir(), ".local", "state");
  return join(base, "harness", "learning");
}

export function learningFile(lesson, cwd, env = process.env) {
  const key = createHash("sha256").update(`${cwd}\0${lesson}`).digest("hex");
  return join(learningDirectory(env), `${key}.json`);
}

export function compareLearning(baseline, current) {
  const categories = ["original", "regression", "newCases"];
  for (const category of categories) {
    if (!baseline?.[category] || !current?.[category]) throw new Error(`Missing ${category} results.`);
  }
  const failed = results => Object.values(results).filter(result => !result.passed).length;
  const originalFixed = failed(baseline.original) > 0 && failed(current.original) === 0;
  const noRegressions = failed(baseline.regression) === 0 && failed(current.regression) === 0;
  const generalization = failed(current.newCases) < failed(baseline.newCases);
  return {
    learned: originalFixed && noRegressions && generalization,
    originalFixed, noRegressions, generalization,
    failures: Object.fromEntries(categories.map(category => [category, { before: failed(baseline[category]), after: failed(current[category]) }])),
  };
}

export function registerVerifiers(pi, verifiers, env = process.env) {
  const names = Object.keys(verifiers);
  if (!names.length) return;
  const runOne = async (name, cwd, signal) => {
    if (!Object.hasOwn(verifiers, name)) throw new Error(`Unknown verifier: ${name}`);
    if (signal?.aborted) throw new Error("Verifier cancelled.");
    const verifier = verifiers[name];
    const result = await pi.exec(verifier.command, verifier.args, { cwd, signal, timeout: verifier.timeout * 1000, maxBuffer: 1024 * 1024 });
    if (signal?.aborted) throw new Error("Verifier cancelled.");
    const passed = result.code === 0 && !result.killed && !result.truncated;
    const output = `${result.stdout ?? ""}${result.stderr ? `\n${result.stderr}` : ""}`.slice(0, MAX_OUTPUT);
    return {
      content: [{ type: "text", text: `Verifier: ${name}\nStatus: ${passed ? "passed" : "failed or incomplete"}\nExit: ${result.code ?? "unknown"}\n${output}${output.length === MAX_OUTPUT ? "\n[Output truncated.]" : ""}` }],
      details: { name, passed, exitCode: result.code, killed: Boolean(result.killed), truncated: Boolean(result.truncated) },
      isError: !passed,
    };
  };
  const validateCases = params => {
    if (!params || typeof params.lesson !== "string" || !params.lesson.trim() || params.lesson.length > 200) throw new Error("Invalid lesson identifier.");
    for (const category of ["original", "regression", "newCases"]) {
      if (!Array.isArray(params[category]) || params[category].some(name => typeof name !== "string" || !Object.hasOwn(verifiers, name))) throw new Error(`Invalid ${category} verifier list.`);
    }
    if (!params.original.length || !params.newCases.length) throw new Error("At least one original and one new-case verifier are required.");
  };
  const runSuite = async (params, ctx, signal) => {
    validateCases(params);
    const categories = ["original", "regression", "newCases"];
    const ordered = [];
    for (const category of categories) for (const name of new Set(params[category])) if (!ordered.includes(name)) ordered.push(name);
    const serialNames = ordered.filter(name => verifiers[name].parallel !== true);
    const parallelNames = ordered.filter(name => verifiers[name].parallel === true);
    const details = new Map();
    for (const name of serialNames) details.set(name, (await runOne(name, ctx.cwd, signal)).details);
    const limit = concurrencyLimit(env);
    for (let index = 0; index < parallelNames.length; index += limit) {
      const batch = parallelNames.slice(index, index + limit);
      const settled = await Promise.allSettled(batch.map(async name => [name, (await runOne(name, ctx.cwd, signal)).details]));
      for (const outcome of settled) {
        if (outcome.status === "rejected") throw outcome.reason;
        details.set(outcome.value[0], outcome.value[1]);
      }
    }
    const results = {};
    for (const category of categories) {
      results[category] = Object.fromEntries([...new Set(params[category])].map(name => [name, details.get(name)]));
    }
    return results;
  };
  pi.registerTool({
    name: "run_verifier",
    label: "Run a configured verifier",
    description: `Run one user-configured verifier with fixed arguments in the current directory. Available: ${names.join(", ")}. A passing check proves only the conditions it actually exercises.`,
    parameters: { type: "object", properties: { name: { type: "string", enum: names } }, required: ["name"], additionalProperties: false },
    async execute(_id, params, signal, _update, ctx) {
      if (!Object.hasOwn(verifiers, params.name)) throw new Error("Unknown verifier.");
      return runOne(params.name, ctx.cwd, signal);
    },
  });
  pi.registerTool({
    name: "learning_baseline",
    label: "Record a learning baseline",
    description: "Run configured verifiers and store their before-learning outcomes for a lesson in the active project. Original and new-case verifiers are required; regression verifiers are optional. Results are keyed by project and lesson.",
    parameters: { type: "object", properties: { lesson: { type: "string" }, original: { type: "array", items: { type: "string" } }, regression: { type: "array", items: { type: "string" } }, newCases: { type: "array", items: { type: "string" } } }, required: ["lesson", "original", "newCases"], additionalProperties: false },
    async execute(_id, params, signal, _update, ctx) {
      const current = await runSuite({ lesson: params.lesson, original: params.original, regression: params.regression ?? [], newCases: params.newCases }, ctx, signal);
      const file = learningFile(params.lesson, ctx.cwd, env);
      mkdirSync(learningDirectory(env), { recursive: true, mode: 0o700 });
      writeFileSync(file, JSON.stringify({ version: 1, lesson: params.lesson, cwd: ctx.cwd, recordedAt: new Date().toISOString(), results: current }, null, 2), { mode: 0o600 });
      const passed = Object.values(current).flatMap(category => Object.values(category)).filter(result => result.passed).length;
      const total = Object.values(current).flatMap(category => Object.values(category)).length;
      return { content: [{ type: "text", text: `Recorded baseline for ${params.lesson}: ${passed}/${total} verifiers passed.` }], details: { file, results: current } };
    },
  });
  pi.registerTool({
    name: "learning_verify",
    label: "Verify a learning improvement",
    description: "Compare configured verifier outcomes with a stored baseline. Requires the original failure to be fixed, no regressions, and fewer failures on new cases. Returns learned only when all three conditions hold.",
    parameters: { type: "object", properties: { lesson: { type: "string" }, original: { type: "array", items: { type: "string" } }, regression: { type: "array", items: { type: "string" } }, newCases: { type: "array", items: { type: "string" } } }, required: ["lesson", "original", "newCases"], additionalProperties: false },
    async execute(_id, params, signal, _update, ctx) {
      const file = learningFile(params.lesson, ctx.cwd, env);
      if (!existsSync(file)) throw new Error("No baseline exists for this lesson. Run learning_baseline first.");
      const baseline = JSON.parse(readFileSync(file, "utf8"));
      if (baseline.version !== 1 || baseline.lesson !== params.lesson || baseline.cwd !== ctx.cwd) throw new Error("Baseline does not match this project and lesson.");
      const current = await runSuite({ lesson: params.lesson, original: params.original, regression: params.regression ?? [], newCases: params.newCases }, ctx, signal);
      const comparison = compareLearning(baseline.results, current);
      return {
        content: [{ type: "text", text: JSON.stringify(comparison, null, 2) }],
        details: comparison,
        isError: !comparison.learned,
      };
    },
  });
}

export default function (pi) {
  const path = verifierConfigPath();
  if (!existsSync(path)) return;
  try { registerVerifiers(pi, JSON.parse(readFileSync(path, "utf8"))); }
  catch { /* An invalid verifier configuration leaves verifier tools disabled. */ }
}
