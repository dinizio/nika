import test from "node:test";
import assert from "node:assert/strict";
import { registerVerifiers } from "../harness/plugins/verification/extensions/verification.js";

test("verifiers run only fixed configured commands and report actual results", async () => {
  let tool;
  const calls = [];
  const pi = { registerTool: value => { tool = value; }, exec: async (...args) => { calls.push(args); return { code: 0, stdout: "ok", stderr: "" }; } };
  registerVerifiers(pi, { example: { command: "/nix/store/example/bin/check", args: ["--fixed"], timeout: 5 } });
  const result = await tool.execute("id", { name: "example" }, undefined, undefined, { cwd: "/tmp" });
  assert.equal(result.details.passed, true);
  assert.deepEqual(calls[0].slice(0, 2), ["/nix/store/example/bin/check", ["--fixed"]]);
  assert.equal(calls[0][2].cwd, "/tmp");
  await assert.rejects(tool.execute("id", { name: "__proto__" }, undefined, undefined, { cwd: "/tmp" }), /Unknown/);
});

test("failed and interrupted verifiers cannot report success", async () => {
  let tool;
  const pi = { registerTool: value => { tool = value; }, exec: async () => ({ code: 0, killed: true, stdout: "", stderr: "" }) };
  registerVerifiers(pi, { check: { command: "/nix/store/example/bin/check", args: [], timeout: 1 } });
  const result = await tool.execute("id", { name: "check" }, undefined, undefined, { cwd: "/tmp" });
  assert.equal(result.details.passed, false);
  assert.equal(result.isError, true);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(tool.execute("id", { name: "check" }, controller.signal, undefined, { cwd: "/tmp" }), /cancelled/);
});
