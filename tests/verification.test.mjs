import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareLearning, registerVerifiers } from "../harness/plugins/verification/extensions/verification.js";

function setup(exec) {
  const tools = {}, calls = [];
  const pi = { registerTool: value => { tools[value.name] = value; }, exec: async (...args) => { calls.push(args); return exec(...args); } };
  registerVerifiers(pi, {
    original: { command: "/nix/store/example/original", args: [], timeout: 5 },
    regression: { command: "/nix/store/example/regression", args: [], timeout: 5 },
    novel: { command: "/nix/store/example/novel", args: [], timeout: 5 },
  }, process.env);
  return { tools, calls };
}

test("verifiers run only fixed configured commands and report actual results", async () => {
  const { tools, calls } = setup(() => ({ code: 0, stdout: "ok", stderr: "" }));
  const result = await tools.run_verifier.execute("id", { name: "original" }, undefined, undefined, { cwd: "/tmp" });
  assert.equal(result.details.passed, true);
  assert.deepEqual(calls[0].slice(0, 2), ["/nix/store/example/original", []]);
  await assert.rejects(tools.run_verifier.execute("id", { name: "__proto__" }, undefined, undefined, { cwd: "/tmp" }), /Unknown/);
});

test("failed and interrupted verifiers cannot report success", async () => {
  const { tools } = setup(() => ({ code: 0, killed: true, stdout: "", stderr: "" }));
  const result = await tools.run_verifier.execute("id", { name: "original" }, undefined, undefined, { cwd: "/tmp" });
  assert.equal(result.details.passed, false);
  assert.equal(result.isError, true);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(tools.run_verifier.execute("id", { name: "original" }, controller.signal, undefined, { cwd: "/tmp" }), /cancelled/);
});

test("learning comparison requires original fix, no regressions, and new-case improvement", () => {
  const pass = { passed: true }, fail = { passed: false };
  const baseline = { original: { a: fail }, regression: { b: pass }, newCases: { c: fail, d: fail } };
  assert.deepEqual(compareLearning(baseline, { original: { a: pass }, regression: { b: pass }, newCases: { c: pass, d: fail } }), {
    learned: true, originalFixed: true, noRegressions: true, generalization: true,
    failures: { original: { before: 1, after: 0 }, regression: { before: 0, after: 0 }, newCases: { before: 2, after: 1 } },
  });
  assert.equal(compareLearning(baseline, { original: { a: fail }, regression: { b: pass }, newCases: { c: pass, d: pass } }).learned, false);
  assert.equal(compareLearning(baseline, { original: { a: pass }, regression: { b: fail }, newCases: { c: pass, d: pass } }).learned, false);
  assert.equal(compareLearning(baseline, { original: { a: pass }, regression: { b: pass }, newCases: { c: pass, d: fail } }).learned, true);
});

test("learning baseline and verify persist and compare real verifier exit codes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "learning-test-"));
  const previous = process.env.XDG_STATE_HOME;
  process.env.XDG_STATE_HOME = join(dir, "state");
  let states = { original: 1, regression: 0, novel: 1 };
  const { tools } = setup((_command) => {
    const key = _command.split("/").at(-1);
    return { code: states[key], stdout: "", stderr: "" };
  });
  try {
    const ctx = { cwd: dir };
    const params = { lesson: "fix-auth", original: ["original"], regression: ["regression"], newCases: ["novel"] };
    await tools.learning_baseline.execute("1", params, undefined, undefined, ctx);
    states = { original: 0, regression: 0, novel: 0 };
    const result = await tools.learning_verify.execute("2", params, undefined, undefined, ctx);
    assert.equal(result.details.learned, true);
    states.novel = 1;
    const failed = await tools.learning_verify.execute("3", params, undefined, undefined, ctx);
    assert.equal(failed.details.learned, false);
    assert.equal(failed.isError, true);
  } finally {
    if (previous === undefined) delete process.env.XDG_STATE_HOME; else process.env.XDG_STATE_HOME = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});
