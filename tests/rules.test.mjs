import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import rules, { applicableRules, globToRegExp, readProjectRules } from "../harness/plugins/rules/extensions/rules.ts";

function withProject(run) {
  const cwd = mkdtempSync(join(tmpdir(), "rules-test-"));
  try { mkdirSync(join(cwd, ".agents", "rules"), { recursive: true }); return run(cwd); }
  finally { rmSync(cwd, { recursive: true, force: true }); }
}

test("project rules are loaded automatically rather than selected as skills", () => withProject(cwd => {
  writeFileSync(join(cwd, ".agents/rules/general.md"), "Always check the requirements.\n");
  writeFileSync(join(cwd, ".agents/rules/testing.mdc"), "---\ndescription: Testing\nalwaysApply: true\n---\nRun tests.\n");
  const result = readProjectRules(cwd);
  assert.equal(result.rules.length, 2);
  assert.match(result.rules[1].text, /Run tests/);
}));

test("legacy .pi rules are not loaded", () => withProject(cwd => {
  mkdirSync(join(cwd, ".pi/rules"), { recursive: true });
  writeFileSync(join(cwd, ".pi/rules/old.md"), "Old rule.");
  writeFileSync(join(cwd, ".agents/rules/new.md"), "New rule.");
  const result = readProjectRules(cwd);
  assert.deepEqual(result.rules.map(rule => [rule.name, rule.path]), [["new", ".agents/rules/new.md"]]);
}));

test("conditional .mdc rules match globs and manual mentions; symlinks are rejected", () => withProject(cwd => {
  writeFileSync(join(cwd, ".agents/rules/frontend.mdc"), "---\nglobs: src/**/*.tsx\nalwaysApply: false\n---\nUse named exports.\n");
  writeFileSync(join(cwd, ".agents/rules/manual.mdc"), "---\ndescription: Review style\n---\nCheck the tone.\n");
  const result = readProjectRules(cwd);
  assert.equal(result.rules.length, 2);
  assert.equal(applicableRules(result.rules, { touched: ["src/components/App.tsx"] }).length, 1);
  assert.equal(applicableRules(result.rules, { touched: ["src/components/App.css"] }).length, 0);
  assert.equal(applicableRules(result.rules, { prompt: "@manual please check this" }).length, 1);
  assert.equal(globToRegExp("src/**/*.ts").test("src/api/a/b.ts"), true);
  rmSync(join(cwd, ".agents/rules/manual.mdc"));
  rmSync(join(cwd, ".agents/rules/frontend.mdc"));
  symlinkSync("/etc/passwd", join(cwd, ".agents/rules/link.md"));
  assert.throws(() => readProjectRules(cwd), /Symbolic links/);
}));

test("cached rule parsing follows file changes", () => withProject(cwd => {
  const file = join(cwd, ".agents/rules/general.md");
  writeFileSync(file, "First version.\n");
  assert.match(readProjectRules(cwd).rules[0].text, /First version/);
  writeFileSync(file, "Second version.\n");
  assert.match(readProjectRules(cwd).rules[0].text, /Second version/);
}));

test("trusted project rules are injected and untrusted rules block agent tools", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "rules-test-"));
  try {
    mkdirSync(join(cwd, ".agents/rules"), { recursive: true });
    writeFileSync(join(cwd, ".agents/rules/general.md"), "Use named exports.");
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
    assert.equal(await handlers.tool_call({ toolName: "read", input: { path: "README.md" } }), undefined);
    trusted = false;
    await handlers.before_agent_start({ systemPromptOptions: { sections: {} } }, ctx);
    assert.equal((await handlers.tool_call({ toolName: "read", input: { path: "README.md" } })).block, true);
    const rejected = {};
    events.emit("rules:request", rejected);
    assert.match(rejected.issue, /require Pi project trust/);
    assert.equal(rejected.instructions, "");
    trusted = true;
    await handlers.before_agent_start({ systemPromptOptions: { sections: {} } }, ctx);
    assert.equal(await handlers.tool_call({ toolName: "read", input: { path: "README.md" } }), undefined);
    assert.equal(typeof commands.rules.handler, "function");
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test("proposed project rules require trust and approval and never overwrite", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "rules-test-"));
  try {
    const handlers = {}, commands = {}, tools = {};
    rules({ on: (name, fn) => { handlers[name] = fn; }, registerCommand: (name, command) => { commands[name] = command; }, registerTool: tool => { tools[tool.name] = tool; }, events: { on() {}, emit() {} } });
    let trusted = false;
    const ctx = { cwd, hasUI: true, isProjectTrusted: () => trusted, ui: { confirm: async () => true, notify() {} } };
    await handlers.before_agent_start({ systemPromptOptions: { sections: {} } }, ctx);
    await assert.rejects(tools.propose_project_rule.execute("1", { name: "testing", content: "Run tests." }, undefined, undefined, ctx), /trust/);
    trusted = true;
    await handlers.before_agent_start({ systemPromptOptions: { sections: {} } }, ctx);
    await tools.propose_project_rule.execute("2", { name: "testing", content: "Run tests." }, undefined, undefined, ctx);
    assert.match(readFileSync(join(cwd, ".agents/rules/testing.md"), "utf8"), /Run tests/);
    await assert.rejects(tools.propose_project_rule.execute("3", { name: "testing", content: "Other." }, undefined, undefined, ctx), /already exists/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
