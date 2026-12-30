import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import subagents, { createAgentManager, formatAgentWidget } from "../harness/plugins/subagents/extensions/subagents.js";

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

test("manager rejects invalid input and enforces a concurrency limit", async () => {
  const manager = createAgentManager({ launch });
  const params = { role: "planner", task: "Plan", model: { provider: "mock", id: "mock" }, cwd: process.cwd() };
  try {
    await assert.rejects(manager.start({ ...params, role: "__proto__" }), /Invalid role/);
    await Promise.all(Array.from({ length: 4 }, () => manager.start(params)));
    await assert.rejects(manager.start(params), /limit reached/);
    assert.throws(() => manager.status("missing"), /Unknown/);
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
    const widget = formatAgentWidget([result]).join("\n");
    assert.match(widget, /explorer/);
    assert.match(widget, /grep login/);
    assert.match(widget, /auth.service.ts/);
  } finally { manager.closeAll(); }
});

test("extension registers lifecycle tools and rejects unapproved implementers", async () => {
  const handlers = {}, tools = {}, commands = {};
  subagents({ on: (name, fn) => { handlers[name] = fn; }, registerTool: tool => { tools[tool.name] = tool; }, registerCommand: (name, command) => { commands[name] = command; }, appendUsage() {} });
  const event = { systemPromptOptions: { sections: {} } };
  await handlers.before_agent_start(event);
  assert.match(event.systemPromptOptions.sections.subagents, /Delegation rules/);
  assert.deepEqual(Object.keys(tools).sort(), ["agent_status", "close_agent", "send_agent", "spawn_agent", "wait_agent"]);
  assert.equal(typeof commands.agents.handler, "function");
  for (const role of ["coordinator", "analyst", "architect", "designer", "developer", "explorer", "researcher", "tester", "reviewer"]) assert.ok(tools.spawn_agent.parameters.properties.role.enum.includes(role));
  const ctx = { cwd: "/tmp", model: { provider: "mock", id: "mock" }, hasUI: false };
  await assert.rejects(tools.spawn_agent.execute("1", { role: "implementer", task: "Change files" }, undefined, undefined, ctx), /approval/);
  ctx.hasUI = true; ctx.ui = { confirm: async () => false, setWidget() {} };
  await assert.rejects(tools.spawn_agent.execute("1", { role: "implementer", task: "Change files" }, undefined, undefined, ctx), /not approved/);
  await handlers.session_shutdown();
});
