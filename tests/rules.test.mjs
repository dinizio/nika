import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import rules, { readProjectRules } from "../harness/plugins/rules/extensions/rules.js";

function withProject(run) {
  const cwd = mkdtempSync(join(tmpdir(), "rules-test-"));
  try { mkdirSync(join(cwd, ".pi", "rules"), { recursive: true }); return run(cwd); }
  finally { rmSync(cwd, { recursive: true, force: true }); }
}

test("project rules are loaded automatically rather than selected as skills", () => withProject(cwd => {
  writeFileSync(join(cwd, ".pi/rules/general.md"), "Always check the requirements.\n");
  writeFileSync(join(cwd, ".pi/rules/testing.mdc"), "---\ndescription: Testing\nalwaysApply: true\n---\nRun tests.\n");
  const result = readProjectRules(cwd);
  assert.equal(result.rules.length, 2);
  assert.match(result.rules[1].text, /Run tests/);
}));

test("conditional .mdc rules and symlinks are rejected rather than silently ignored", () => withProject(cwd => {
  const file = join(cwd, ".pi/rules/frontend.mdc");
  writeFileSync(file, "---\nglobs: src/**/*.tsx\nalwaysApply: false\n---\nUse named exports.\n");
  assert.throws(() => readProjectRules(cwd), /unsupported/);
  rmSync(file);
  symlinkSync("/etc/passwd", join(cwd, ".pi/rules/link.md"));
  assert.throws(() => readProjectRules(cwd), /Symbolic links/);
}));

test("trusted project rules are injected and untrusted rules block agent tools", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "rules-test-"));
  try {
    mkdirSync(join(cwd, ".pi/rules"), { recursive: true });
    writeFileSync(join(cwd, ".pi/rules/general.md"), "Use named exports.");
    const handlers = {}, commands = {}, listeners = {};
    const events = { on: (name, fn) => { listeners[name] = fn; }, emit: (name, payload) => listeners[name]?.(payload) };
    rules({ on: (name, fn) => { handlers[name] = fn; }, registerCommand: (name, command) => { commands[name] = command; }, events });
    const event = { systemPromptOptions: { sections: {} } };
    let trusted = true;
    const ctx = { cwd, hasUI: false, isProjectTrusted: () => trusted };
    await handlers.before_agent_start(event, ctx);
    assert.match(event.systemPromptOptions.sections.project_rules, /Use named exports/);
    const inherited = {};
    events.emit("rules:request", inherited);
    assert.match(inherited.instructions, /Use named exports/);
    assert.equal(await handlers.tool_call(), undefined);
    trusted = false;
    await handlers.before_agent_start({ systemPromptOptions: { sections: {} } }, ctx);
    assert.equal((await handlers.tool_call()).block, true);
    const rejected = {};
    events.emit("rules:request", rejected);
    assert.match(rejected.issue, /require Pi project trust/);
    assert.equal(rejected.instructions, "");
    trusted = true;
    await handlers.before_agent_start({ systemPromptOptions: { sections: {} } }, ctx);
    assert.equal(await handlers.tool_call(), undefined);
    assert.equal(typeof commands.rules.handler, "function");
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
