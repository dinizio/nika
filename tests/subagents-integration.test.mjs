import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentManager } from "../harness/plugins/subagents/extensions/subagents.js";

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function wait(manager, id) {
  for (let i = 0; i < 300; i++) { const s = manager.status(id); if (s.status !== "running") return s; await pause(50); }
  throw new Error("Timed out waiting for Pi");
}

test("real Pi RPC subagent supports a follow-up with preserved context", { timeout: 45000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "subagents-integration-"));
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(JSON.parse(body));
    res.writeHead(200, { "content-type": "text/event-stream" });
    const chunk = { id: "mock", object: "chat.completion.chunk", created: 1, model: "mock", choices: [{ index: 0, delta: { role: "assistant", content: `Status: DONE. Report ${requests.length}.` }, finish_reason: null }] };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    chunk.choices[0] = { index: 0, delta: {}, finish_reason: "stop" };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    res.end("data: [DONE]\n\n");
  });
  let manager;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const agent = join(dir, "agent");
    await mkdir(agent);
    await writeFile(join(agent, "models.json"), JSON.stringify({ providers: { mock: { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, api: "openai-completions", apiKey: "local-test", models: [{ id: "mock" }] } } }));
    manager = createAgentManager({ launch: (command, args, options) => spawn(command, args, { ...options, env: { ...process.env, HOME: dir, PI_CODING_AGENT_DIR: agent, XDG_STATE_HOME: join(dir, "state") } }) });
    const started = await manager.start({ role: "reviewer", task: "Review the research summary.", projectInstructions: "Always follow the violet project rule.", cwd: dir, model: { provider: "mock", id: "mock" } });
    assert.match((await wait(manager, started.id)).result, /Report 1/);
    await manager.send(started.id, "Check the conclusions too.");
    assert.match((await wait(manager, started.id)).result, /Report 2/);
    assert.equal(requests.length, 2);
    assert.match(JSON.stringify(requests[0].messages), /Always follow the violet project rule/);
    assert.match(JSON.stringify(requests[1].messages), /Review the research summary/);
    assert.match(JSON.stringify(requests[1].messages), /Check the conclusions too/);
    const names = (requests[0].tools ?? []).map(tool => tool.function?.name);
    assert.ok(!names.includes("bash") && !names.includes("edit") && !names.includes("write"));
  } finally {
    manager?.closeAll();
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
