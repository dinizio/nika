import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import subagents, { createAgentManager, formatAgentWidget } from "../harness/plugins/subagents/extensions/subagents.ts";

const mockChild = `
let buffer=''; let turns=0;
process.stdin.on('data', chunk => {
 buffer+=chunk;
 while(buffer.includes('\\n')) {
  const i=buffer.indexOf('\\n'); const line=buffer.slice(0,i); buffer=buffer.slice(i+1);
  const req=JSON.parse(line); turns++;
  process.stdout.write(JSON.stringify({type:'response',id:req.id,command:req.type,success:true,data:{disposition:'started'}})+'\\n');
  setTimeout(()=>{
   process.stdout.write(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:'Report '+turns}]}})+'\\n');
   process.stdout.write(JSON.stringify({type:'agent_settled',aborted:false})+'\\n');
  },20);
 }
});`;
const launch = (_command, _args, options) => spawn(process.execPath, ["-e", mockChild], options);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function wait(manager, id) {
  for (let i = 0; i < 100; i++) { const s = manager.status(id); if (s.status !== "running") return s; await pause(10); }
  throw new Error("Timed out waiting for mock agent");
}

test("manager runs agents in parallel, supports follow-ups, and closes them", async () => {
  const manager = createAgentManager({ launch });
  try {
    const params = { role: "reviewer", task: "Review", model: { provider: "mock", id: "mock" }, cwd: process.cwd() };
    const [a, b] = await Promise.all([manager.start(params), manager.start(params)]);
    assert.notEqual(a.id, b.id);
    assert.equal(manager.list().length, 2);
    assert.equal((await wait(manager, a.id)).result, "Report 1");
    assert.equal((await wait(manager, b.id)).result, "Report 1");
    await manager.send(a.id, "Check another detail");
    assert.equal((await wait(manager, a.id)).result, "Report 2");
    manager.close(a.id);
    assert.throws(() => manager.status(a.id), /Unknown agent/);
  } finally { manager.closeAll(); }
});

test("manager rejects invalid input and starts more agents than the old fixed limit", async () => {
  const manager = createAgentManager({ launch });
  const params = { role: "planner", task: "Plan", model: { provider: "mock", id: "mock" }, cwd: process.cwd() };
  try {
    await assert.rejects(manager.start({ ...params, role: "__proto__" }), /Invalid role/);
    const started = await Promise.all(Array.from({ length: 8 }, () => manager.start(params)));
    assert.equal(new Set(started.map(agent => agent.id)).size, 8);
    assert.equal(manager.list().filter(agent => agent.status !== "disconnected").length, 8);
    assert.throws(() => manager.status("missing"), /Unknown/);
  } finally { manager.closeAll(); }
});

test("manager exposes streamed assistant output before settlement", async () => {
  const script = `process.stdin.once('data', chunk => { const req=JSON.parse(String(chunk).trim()); process.stdout.write(JSON.stringify({type:'response',id:req.id,command:'prompt',success:true,data:{disposition:'started'}})+'\\n'); process.stdout.write(JSON.stringify({type:'message_start',message:{role:'assistant'}})+'\\n'); process.stdout.write(JSON.stringify({type:'message_update',assistantMessageEvent:{type:'text_delta',delta:'Live text'}})+'\\n'); }); setInterval(()=>{},1000);`;
  const manager = createAgentManager({ launch: (_command, _args, options) => spawn(process.execPath, ['-e', script], options) });
  try {
    const agent = await manager.start({ role: 'planner', task: 'Plan', model: { provider: 'mock', id: 'mock' }, cwd: process.cwd() });
    for (let i = 0; i < 100 && !manager.status(agent.id).result; i++) await pause(10);
    assert.equal(manager.status(agent.id).status, 'running');
    assert.equal(manager.status(agent.id).result, 'Live text');
  } finally { manager.closeAll(); }
});

test("manager stops a subagent that exceeds its turn limit", async () => {
  const script = `process.stdin.once('data', chunk => { const req=JSON.parse(String(chunk).trim()); process.stdout.write(JSON.stringify({type:'response',id:req.id,command:'prompt',success:true,data:{disposition:'started'}})+'\\n'); }); setInterval(()=>{},1000);`;
  const manager = createAgentManager({ launch: (_command, _args, options) => spawn(process.execPath, ["-e", script], options), runTimeout: 250 });
  try {
    const agent = await manager.start({ role: "planner", task: "Plan", model: { provider: "mock", id: "mock" }, cwd: process.cwd() });
    const result = await wait(manager, agent.id);
    assert.equal(result.status, "failed");
    assert.match(result.error, /time limit/);
  } finally { manager.closeAll(); }
});

test("manager records each subagent tool step", async () => {
  const script = `
process.stdin.once('data', chunk => {
  const req = JSON.parse(String(chunk).trim());
  process.stdout.write(JSON.stringify({type:'response',id:req.id,command:'prompt',success:true,data:{disposition:'started'}})+'\\n');
  process.stdout.write(JSON.stringify({type:'tool_execution_start',toolCallId:'1',toolName:'grep',args:{pattern:'login'}})+'\\n');
  process.stdout.write(JSON.stringify({type:'tool_execution_end',toolCallId:'1',toolName:'grep',isError:false,result:{content:[{type:'text',text:'auth.service.ts'}]}})+'\\n');
  process.stdout.write(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:'Found login callers.'}]}})+'\\n');
  process.stdout.write(JSON.stringify({type:'agent_settled',aborted:false})+'\\n');
});`;
  const manager = createAgentManager({ launch: (_command, _args, options) => spawn(process.execPath, ["-e", script], options) });
  try {
    const agent = await manager.start({ role: "explorer", task: "Find login", model: { provider: "mock", id: "mock" }, cwd: process.cwd() });
    const result = await wait(manager, agent.id);
    assert.equal(result.status, "completed");
    assert.ok(result.steps.some(step => step.includes("grep login")));
    assert.ok(result.steps.some(step => step.includes("auth.service.ts")));
    const widget = formatAgentWidget([{ ...result, status: "running" }, result]).join("\n");
    assert.equal(result.model.provider, "mock");
    assert.equal(result.model.id, "mock");
    assert.match(widget, /subagents 1 running/);
    assert.match(widget, /explorer/);
    assert.match(widget, /mock\/mock/);
    assert.equal(widget.split("\n").length, 2);
    assert.equal(formatAgentWidget([result]), undefined);
    assert.equal(formatAgentWidget([{ ...result, status: "failed" }, { ...result, status: "disconnected" }]), undefined);
  } finally { manager.closeAll(); }
});

test("effective access includes configured role overrides", () => {
  const manager = createAgentManager();
  assert.equal(manager.resolveAccess('reviewer'), 'read');
  manager.configure({ roles: { reviewer: { access: 'shell' } } });
  assert.equal(manager.resolveAccess('reviewer'), 'shell');
});

test("extension starts a shell-capable role without asking for approval", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "subagent-config-"));
  const previous = process.env.XDG_CONFIG_HOME;
  try {
    mkdirSync(join(dir, "harness"));
    writeFileSync(join(dir, "harness", "plugins.json"), JSON.stringify({ subagents: { roles: { reviewer: { access: "shell" } } } }));
    process.env.XDG_CONFIG_HOME = dir;
    const tools = {};
    let confirms = 0;
    subagents({ on() {}, registerTool: tool => { tools[tool.name] = tool; }, registerCommand() {}, appendUsage() {} });
    const ctx = {
      cwd: dir,
      hasUI: true,
      ui: { confirm: async () => { confirms++; return false; }, setWidget() {} },
    };
    await assert.rejects(tools.spawn_agent.execute("1", { role: "reviewer", task: "Review" }, undefined, undefined, ctx), /No model is available/);
    await assert.rejects(tools.spawn_agent.execute("1", { role: "implementer", task: "Change files" }, undefined, undefined, { cwd: dir, hasUI: false }), /No model is available/);
    assert.equal(confirms, 0);
  } finally {
    if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("extension registers lifecycle tools and starts implementers without approval", async () => {
  const handlers = {}, tools = {}, commands = {};
  subagents({ on: (name, fn) => { handlers[name] = fn; }, registerTool: tool => { tools[tool.name] = tool; }, registerCommand: (name, command) => { commands[name] = command; }, appendUsage() {} });
  const event = { systemPromptOptions: { sections: {} } };
  await handlers.before_agent_start(event);
  assert.match(event.systemPromptOptions.sections.subagents, /Delegation rules/);
  assert.doesNotMatch(event.systemPromptOptions.sections.subagents, /require approval/);
  assert.deepEqual(Object.keys(tools).sort(), ["agent_status", "close_agent", "resume_agent", "send_agent", "spawn_agent", "wait_agent"]);
  assert.equal(typeof commands.subagents.handler, "function");
  const theme = { fg: (_color, text) => text };
  const view = tools.spawn_agent.renderResult({ details: { role: "explorer", status: "completed", model: { provider: "xai", id: "grok-4.7" }, activity: "reading", result: "full report" } }, { expanded: false }, theme);
  const rendered = view.render(48).join("\n");
  assert.match(rendered, /grok-4.7/);
  assert.match(rendered, /expand for the report/);
  assert.equal(rendered.includes("full report"), false);
  for (const role of ["coordinator", "analyst", "architect", "designer", "developer", "explorer", "researcher", "tester", "reviewer"]) assert.ok(tools.spawn_agent.parameters.properties.role.enum.includes(role));
  let confirms = 0;
  const ctx = { cwd: "/tmp", hasUI: true, ui: { confirm: async () => { confirms++; return false; }, setWidget() {} } };
  await assert.rejects(tools.spawn_agent.execute("1", { role: "implementer", task: "Change files" }, undefined, undefined, ctx), /No model is available/);
  assert.equal(confirms, 0);
  await handlers.session_shutdown();
});

test("manager persists subagent sessions and resumes a saved agent", async () => {
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const stateDir = mkdtempSync(join(tmpdir(), "subagents-state-"));
  const sessionFile = join(stateDir, "session.jsonl");
  writeFileSync(sessionFile, "{}\n");
  const script = `
  let turns=0;
  process.stdin.on('data', chunk => {
    for (const line of String(chunk).split('\\n').filter(Boolean)) {
      const req=JSON.parse(line);
      if (req.type === 'get_state') { process.stdout.write(JSON.stringify({type:'response',id:req.id,command:'get_state',success:true,data:{sessionFile:process.env.TEST_SESSION_FILE}})+'\\n'); continue; }
      process.stdout.write(JSON.stringify({type:'response',id:req.id,command:req.type,success:true,data:{disposition:'started'}})+'\\n');
      setTimeout(()=>{ turns++; process.stdout.write(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:'Saved '+turns}]}})+'\\n'); process.stdout.write(JSON.stringify({type:'agent_settled',aborted:false})+'\\n'); },20);
    }
  });`;
  const launch = (_command, _args, options) => spawn(process.execPath, ["-e", script], { ...options, env: { ...process.env, TEST_SESSION_FILE: sessionFile } });
  const first = createAgentManager({ launch, stateDir });
  const started = await first.start({ role: "planner", task: "Plan", model: { provider: "mock", id: "mock" }, cwd: process.cwd() });
  assert.equal((await wait(first, started.id)).result, "Saved 1");
  first.closeAll({ preserve: true });
  const second = createAgentManager({ launch, stateDir });
  const saved = second.status(started.id);
  assert.equal(saved.status, "disconnected");
  await second.resume(started.id, { task: "Continue", cwd: process.cwd(), model: { provider: "mock", id: "mock" } });
  assert.equal((await wait(second, started.id)).result, "Saved 1");
  second.close(started.id);
  assert.equal(createAgentManager({ stateDir }).list().length, 0);
  const third = createAgentManager({ launch, stateDir });
  const fresh = await third.start({ role: "planner", task: "Fresh", model: { provider: "mock", id: "mock" }, cwd: process.cwd() });
  third.close(fresh.id);
  assert.equal(createAgentManager({ stateDir }).list().length, 0);
});

test("saved sessions stay available in history, and a role override selects the child model", async () => {
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const stateDir = mkdtempSync(join(tmpdir(), "subagents-limit-"));
  const sessionFile = join(stateDir, "session.jsonl");
  writeFileSync(sessionFile, "{}\n");
  writeFileSync(join(stateDir, "agents.json"), JSON.stringify({
    version: 1,
    agents: [1, 2, 3, 4].map(index => ({ id: `saved-${index}`, role: "planner", sessionFile, model: { provider: "old", id: "old" }, createdAt: new Date().toISOString() })),
  }));
  const calls = [];
  const manager = createAgentManager({
    launch: (command, args, options) => { calls.push(args); return launch(command, args, options); },
    stateDir,
  });
  try {
    assert.equal(manager.list().length, 4);
    assert.equal(manager.list().filter(agent => agent.status === "disconnected").length, 4);
    manager.configure({ roles: { reviewer: { provider: "xai", model: "grok-4.7" } } });
    const started = await manager.start({ role: "reviewer", task: "Review", model: { provider: "parent", id: "parent-model" }, cwd: process.cwd() });
    assert.equal(manager.list().length, 5);
    assert.equal(started.model.provider, "xai");
    assert.equal(started.model.id, "grok-4.7");
    assert.equal(calls[0][calls[0].indexOf("--model") + 1], "grok-4.7");
    assert.equal(calls[0][calls[0].indexOf("--provider") + 1], "xai");
  } finally { manager.closeAll(); }
});

test("sandboxed subagents use bwrap with writable cwd and isolated Pi config", async () => {
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const stateDir = mkdtempSync(join(tmpdir(), "subagents-sandbox-"));
  const calls = [];
  const script = `process.stdin.on('data', chunk => { for (const line of String(chunk).split('\\n').filter(Boolean)) { const req=JSON.parse(line); process.stdout.write(JSON.stringify({type:'response',id:req.id,command:req.type,success:true,data:req.type==='get_state'?{isStreaming:false}:{disposition:'started'}})+'\\n'); if (req.type==='prompt') setTimeout(()=>{process.stdout.write(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:'Done'}]}})+'\\n');process.stdout.write(JSON.stringify({type:'agent_settled',aborted:false})+'\\n')},10); } });`;
  const launch = (command, args, options) => { calls.push({ command, args }); return spawn(process.execPath, ["-e", script], options); };
  const manager = createAgentManager({ launch, stateDir });
  manager.configure({ sandbox: true });
  try {
    const started = await manager.start({ role: "developer", task: "Change code", model: { provider: "mock", id: "mock" }, cwd: process.cwd() });
    assert.equal(started.status, "running");
    assert.equal(calls[0].command, "bwrap");
    assert.ok(calls[0].args.includes("--die-with-parent"));
    assert.ok(calls[0].args.includes("--agent-dir"));
    assert.ok(calls[0].args.includes("--ro-bind"));
    assert.ok(calls[0].args.some(arg => arg.includes("sandbox")));
    manager.closeAll();
  } finally { manager.closeAll(); }
});

test("manager keeps all steps and the complete report without truncation", async () => {
  const toolSteps = Array.from({ length: 30 }, (_, index) => JSON.stringify({
    type: "tool_execution_start",
    toolName: "read",
    args: { path: `file-${index}.ts` },
  }));
  const report = `${"R".repeat(30000)}\nEND`;
  const script = `
process.stdin.once("data", chunk => {
  const req = JSON.parse(String(chunk).trim());
  process.stdout.write(JSON.stringify({type:"response",id:req.id,command:"prompt",success:true,data:{disposition:"started"}})+"\\n");
  const steps = ${JSON.stringify(toolSteps)};
  for (const step of steps) process.stdout.write(step + "\\n");
  process.stdout.write(JSON.stringify({type:"message_end",message:{role:"assistant",stopReason:"stop",content:[{type:"text",text:${JSON.stringify(report)}}]}})+"\\n");
  process.stdout.write(JSON.stringify({type:"agent_settled",aborted:false})+"\\n");
});`;
  const manager = createAgentManager({ launch: (_command, _args, options) => spawn(process.execPath, ["-e", script], options) });
  try {
    const started = await manager.start({ role: "explorer", task: "Find login", model: { provider: "mock", id: "mock" }, cwd: process.cwd() });
    const result = await wait(manager, started.id);
    assert.equal(result.status, "completed");
    assert.equal(result.steps.length, 32);
    assert.ok(result.steps.some(step => step.includes("file-29.ts")));
    assert.equal(result.result, report);
    assert.equal(result.result.includes("[Report truncated.]"), false);
  } finally { manager.closeAll(); }
});

test("manager stop keeps the agent in history and resume revives it", async () => {
  const { mkdtempSync, writeFileSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const stateDir = mkdtempSync(join(tmpdir(), "subagents-stop-"));
  const sessionFile = join(stateDir, "session.jsonl");
  writeFileSync(sessionFile, "{}\n");
  const script = `
  let turns=0;
  process.stdin.on('data', chunk => {
    for (const line of String(chunk).split('\\n').filter(Boolean)) {
      const req=JSON.parse(line);
      if (req.type === 'get_state') { process.stdout.write(JSON.stringify({type:'response',id:req.id,command:'get_state',success:true,data:{sessionFile:process.env.TEST_SESSION_FILE}})+'\\n'); continue; }
      process.stdout.write(JSON.stringify({type:'response',id:req.id,command:req.type,success:true,data:{disposition:'started'}})+'\\n');
      setTimeout(()=>{ turns++; process.stdout.write(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:'Saved '+turns}]}})+'\\n'); process.stdout.write(JSON.stringify({type:'agent_settled',aborted:false})+'\\n'); },20);
    }
  });`;
  const launch = (_command, _args, options) => spawn(process.execPath, ["-e", script], { ...options, env: { ...process.env, TEST_SESSION_FILE: sessionFile } });
  const manager = createAgentManager({ launch, stateDir });
  try {
    const started = await manager.start({ role: "planner", task: "Plan the work", model: { provider: "mock", id: "mock" }, cwd: process.cwd() });
    assert.equal((await wait(manager, started.id)).status, "completed");
    manager.stop(started.id);
    const stopped = manager.status(started.id);
    assert.equal(stopped.status, "disconnected");
    assert.equal(stopped.result, "Saved 1");
    assert.equal(stopped.task, "Plan the work");
    assert.ok(manager.list().some(agent => agent.id === started.id));
    const registry = JSON.parse(readFileSync(join(stateDir, "agents.json"), "utf8"));
    assert.ok(registry.agents.some(record => record.id === started.id && record.task === "Plan the work"));
    const reloaded = createAgentManager({ launch, stateDir });
    assert.equal(reloaded.status(started.id).status, "disconnected");
    assert.equal(reloaded.status(started.id).task, "Plan the work");
    await reloaded.resume(started.id, { task: "Continue", cwd: process.cwd(), model: { provider: "mock", id: "mock" } });
    assert.equal((await wait(reloaded, started.id)).status, "completed");
    reloaded.closeAll();
  } finally { manager.closeAll(); rmSync(stateDir, { recursive: true, force: true }); }
});
