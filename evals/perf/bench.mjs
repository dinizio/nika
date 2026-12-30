import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { registerVerifiers } from "../../harness/plugins/verification/extensions/verification.ts";
import { listMemories, selectMemories } from "../../harness/plugins/memory/extensions/memory.ts";
import rulesExtension from "../../harness/plugins/rules/extensions/rules.ts";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function benchVerifiers(parallel) {
  const names = Array.from({ length: 10 }, (_, index) => `verifier-${index}`);
  const verifiers = Object.fromEntries(names.map(name => [name, { command: "/nix/store/example/" + name, args: [], timeout: 30, ...(parallel ? { parallel: true } : {}) }]));
  const tools = {};
  const pi = {
    registerTool: tool => { tools[tool.name] = tool; },
    exec: async () => { await sleep(100); return { code: 0, stdout: "", stderr: "" }; },
  };
  registerVerifiers(pi, verifiers);
  const params = { lesson: "bench", original: names, regression: [], newCases: names.slice(0, 2) };
  const start = performance.now();
  await tools.learning_baseline.execute("1", params, undefined, undefined, { cwd: process.cwd() });
  return { scenario: `verifier-suite-10-${parallel ? "parallel" : "serial"}`, ms: Math.round(performance.now() - start) };
}

async function benchMemories(count) {
  const state = mkdtempSync(join(tmpdir(), "perf-memory-"));
  const env = { XDG_STATE_HOME: state };
  const dir = join(state, "nika", "memory", "global");
  mkdirSync(dir, { recursive: true });
  for (let index = 0; index < count; index++) {
    writeFileSync(join(dir, `00000000-0000-4000-8000-${String(index).padStart(12, "0")}.json`), JSON.stringify({ id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`, text: `Memory number ${index} about testing and performance`, priority: 3, createdAt: new Date(2024, 0, 1).toISOString() }));
  }
  const start = performance.now();
  const iterations = 5;
  for (let index = 0; index < iterations; index++) await selectMemories(process.cwd(), env, "testing performance");
  const elapsed = performance.now() - start;
  rmSync(state, { recursive: true, force: true });
  return { scenario: `memory-select-${count}`, ms: Math.round(elapsed / iterations) };
}

async function benchRules(files, events) {
  const cwd = mkdtempSync(join(tmpdir(), "perf-rules-"));
  try {
    execFileSync("git", ["init", "-q", cwd]);
    mkdirSync(join(cwd, ".agents", "rules"), { recursive: true });
    for (let index = 0; index < files; index++) {
      writeFileSync(join(cwd, ".agents", "rules", `rule-${index}.md`), `Rule ${index}. Always verify the change.\n`);
    }
    const handlers = {}, events_ = {};
    rulesExtension({ on: (name, fn) => { handlers[name] = fn; }, registerCommand: () => {}, events: { on: () => {}, emit: () => {} } });
    const ctx = { cwd, hasUI: false, isProjectTrusted: () => true };
    await handlers.before_agent_start({ systemPromptOptions: { sections: {} }, messageType: "user", prompt: "hello" }, ctx);
    const start = performance.now();
    for (let index = 0; index < events; index++) {
      await handlers.context({ messages: [] }, ctx);
      await handlers.before_agent_start({ systemPromptOptions: { sections: {} }, messageType: "user", prompt: "hello" }, ctx);
    }
    return { scenario: `rules-reload-${files}files-${events}events`, ms: Math.round(performance.now() - start) };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

const results = [];
results.push(await benchVerifiers(false));
results.push(await benchVerifiers(true));
results.push(await benchMemories(1000));
results.push(await benchRules(40, 20));
console.log(JSON.stringify(results, null, 2));
