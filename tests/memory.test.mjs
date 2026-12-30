import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import extension, { addMemory, deleteMemory, listMemories, memoryDirectory, memoryScore, selectMemories } from "../harness/memory/extensions/memory.js";

async function withState(fn) {
  const state = await mkdtemp(join(tmpdir(), "nika-test-"));
  try { await fn({ XDG_STATE_HOME: state }); } finally { await rm(state, { recursive: true, force: true }); }
}

test("memories persist and stay within global or project scope", () => withState(async env => {
  const one = await addMemory("/project/a", "project", "Use tests", env);
  await addMemory("/project/a", "global", "Respond in English", env);
  assert.equal((await selectMemories("/project/a", env)).length, 2);
  assert.equal((await selectMemories("/project/b", env)).length, 1);
  await deleteMemory("/project/a", "project", one.id, env);
  assert.equal((await listMemories("/project/a", "project", env)).length, 0);
  await assert.rejects(deleteMemory("/project/a", "project", "../other", env));
}));

test("invalid input is rejected and priority limits injection", () => withState(async env => {
  await assert.rejects(addMemory("/a", "global", " ", env));
  await assert.rejects(addMemory("/a", "global", "x".repeat(1001), env));
  for (let i = 0; i < 21; i++) await addMemory("/a", "global", `item ${i}`, env);
  const records = await listMemories("/a", "global", env);
  const dir = memoryDirectory("/a", "global", env);
  const item = records[0];
  item.priority = 5;
  await writeFile(join(dir, `${item.id}.json`), JSON.stringify(item));
  const selected = await selectMemories("/a", env);
  assert.equal(selected.length, 20);
  assert.equal(selected[0].id, item.id);
  assert.equal(JSON.parse(await readFile(join(dir, `${item.id}.json`))).priority, 5);
}));

test("memory score rewards lexical relevance without claiming verification", () => {
  const lesson = { text: "Use accessible forms", priority: 3 };
  assert.equal(memoryScore(lesson, "Review accessible forms"), 5);
  assert.equal(memoryScore(lesson, "Check network"), 3);
});

test("extension registers commands and injects saved memory", () => withState(async env => {
  const old = process.env.XDG_STATE_HOME;
  process.env.XDG_STATE_HOME = env.XDG_STATE_HOME;
  try {
    const commands = {}, events = {}, tools = {};
    extension({ registerCommand: (name, command) => { commands[name] = command; }, registerTool: tool => { tools[tool.name] = tool; }, on: (name, fn) => { events[name] = fn; } });
    const notices = [];
    const ctx = { cwd: "/project", hasUI: true, ui: { notify: msg => notices.push(msg) } };
    await commands.remember.handler("project Use tests", ctx);
    assert.match(notices[0], /belongs in the active project/);
    await commands.remember.handler("global Use tests", ctx);
    assert.match(notices[1], /saved/);
    const event = { systemPromptOptions: { sections: {} } };
    await events.before_agent_start(event, ctx);
    assert.match(event.systemPromptOptions.sections.nika_memory, /Use tests/);
    assert.match(event.systemPromptOptions.sections.nika_writing, /unslop/);
    await commands.memories.handler("", ctx);
    const id = notices.at(-1).match(/[a-f0-9-]{36}/)[0];
    await commands.forget.handler(`global ${id}`, ctx);
    assert.equal((await listMemories("/project", "global", env)).length, 0);
    const params = { scope: "global", lesson: "Run tests", evidence: "A regression was found" };
    await assert.rejects(tools.nika_propose_memory.execute("invalid", { ...params, scope: "project" }, undefined, undefined, ctx), /Invalid/);
    ctx.ui.confirm = async () => false;
    await tools.nika_propose_memory.execute("1", params, undefined, undefined, ctx);
    assert.equal((await listMemories("/project", "global", env)).length, 0);
    ctx.ui.confirm = async () => true;
    await tools.nika_propose_memory.execute("2", params, undefined, undefined, ctx);
    assert.equal((await listMemories("/project", "global", env))[0].evidence, params.evidence);
    let confirmations = 0;
    ctx.ui.confirm = async () => { confirmations++; return true; };
    const duplicate = await tools.nika_propose_memory.execute("duplicate", { ...params, lesson: "  run   TESTS  " }, undefined, undefined, ctx);
    assert.match(duplicate.content[0].text, /already exists/);
    assert.equal(confirmations, 0);
    ctx.hasUI = false;
    await tools.nika_propose_memory.execute("3", params, undefined, undefined, ctx);
    assert.equal((await listMemories("/project", "global", env)).length, 1);
  } finally {
    if (old === undefined) delete process.env.XDG_STATE_HOME; else process.env.XDG_STATE_HOME = old;
  }
}));
