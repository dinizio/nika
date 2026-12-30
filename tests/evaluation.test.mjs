import test from "node:test";
import assert from "node:assert/strict";
import { evaluate, parseEvents } from "../evals/peca/run.mjs";

const success = [
  { type: "message_end", message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "OK" }], usage: { totalTokens: 12 } } },
  { type: "agent_settled", aborted: false },
].map(JSON.stringify).join("\n");

test("evaluation pairs control and PECA, reverses order, and isolates state", async () => {
  const calls = [];
  const result = await evaluate([{ id: "case", prompt: "Reply OK", expectedContains: "OK" }], {
    trials: 2,
    exec: async (command, args, options) => { calls.push({ command, args, options }); return { stdout: success }; },
  });
  assert.deepEqual(result.runs.map(run => run.variant), ["control", "peca", "peca", "control"]);
  assert.ok(result.runs.every(run => run.passed && run.tokens === 12));
  assert.ok(calls.every(call => call.command === "pi" && call.args.includes("--no-tools") && call.options.env.XDG_STATE_HOME.startsWith(call.options.cwd)));
  assert.equal(calls[0].args.some(arg => arg.endsWith("peca/extensions/peca.js")), false);
  assert.equal(calls[1].args.some(arg => arg.endsWith("peca/extensions/peca.js")), true);
});

test("evaluation reports incomplete and malformed runs without marking them passed", async () => {
  const tasks = [{ id: "x", prompt: "Test", expectedContains: "OK" }];
  const result = await evaluate(tasks, { exec: async () => ({ stdout: "invalid" }) });
  assert.ok(result.runs.every(run => !run.completed && !run.passed));
  await assert.rejects(evaluate([...tasks, ...tasks]), /unique/);
  assert.equal(parseEvents(success).completed, true);
});
