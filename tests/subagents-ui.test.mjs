import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("parent Pi widget shows each subagent tool step", { timeout: 45000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "subagents-ui-"));
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const payload = JSON.parse(body);
    requests.push(payload);
    const names = (payload.tools ?? []).map(tool => tool.function?.name);
    const parentTurns = requests.filter(item => (item.tools ?? []).some(tool => tool.function?.name === "spawn_agent")).length;
    const childTurns = requests.filter(item => (item.tools ?? []).some(tool => tool.function?.name === "grep") && !(item.tools ?? []).some(tool => tool.function?.name === "spawn_agent")).length;
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (delta, finish = null) => {
      res.write(`data: ${JSON.stringify({ id: "mock", object: "chat.completion.chunk", created: 1, model: "mock", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    };
    if (names.includes("spawn_agent") && parentTurns === 1) {
      send({ role: "assistant", tool_calls: [{ index: 0, id: "call_spawn", type: "function", function: { name: "spawn_agent", arguments: JSON.stringify({ role: "explorer", task: "Find login" }) } }] });
      send({}, "tool_calls");
    } else if (names.includes("grep") && !names.includes("spawn_agent") && childTurns === 1) {
      send({ role: "assistant", tool_calls: [{ index: 0, id: "call_grep", type: "function", function: { name: "grep", arguments: JSON.stringify({ pattern: "login" }) } }] });
      send({}, "tool_calls");
    } else if (names.includes("wait_agent")) {
      const transcript = JSON.stringify(payload.messages);
      if (!transcript.includes("Found login callers.")) {
        const id = transcript.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)?.[0];
        send({ role: "assistant", tool_calls: [{ index: 0, id: "call_wait", type: "function", function: { name: "wait_agent", arguments: JSON.stringify({ id, seconds: 20 }) } }] });
        send({}, "tool_calls");
      } else {
        send({ role: "assistant", content: "Parent saw the explorer finish." });
        send({}, "stop");
      }
    } else {
      send({ role: "assistant", content: names.includes("grep") ? "Found login callers." : "Parent done." });
      send({}, "stop");
    }
    res.end("data: [DONE]\n\n");
  });
  let child;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const agentDir = join(dir, "agent");
    const project = join(dir, "project");
    await mkdir(agentDir);
    await mkdir(project);
    await writeFile(join(project, "auth.service.ts"), "export function login() {}\n");
    await writeFile(join(agentDir, "models.json"), JSON.stringify({ providers: { mock: { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, api: "openai-completions", apiKey: "local-test", models: [{ id: "mock" }] } } }));
    child = spawn("pi", [
      "--mode", "rpc", "--no-session", "--no-extensions", "--no-mcp", "--no-skills", "--no-prompt-templates",
      "--agent-dir", agentDir, "--provider", "mock", "--model", "mock",
      "-e", resolve("harness/plugins/subagents/extensions/subagents.ts"),
    ], {
      cwd: project,
      env: { ...process.env, HOME: dir, PI_CODING_AGENT_DIR: agentDir, XDG_STATE_HOME: join(dir, "state") },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let buffer = "", stderr = "";
    const events = [];
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      buffer += chunk;
      let pos;
      while ((pos = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, pos);
        buffer = buffer.slice(pos + 1);
        if (line) events.push(JSON.parse(line));
      }
    });
    child.stderr.on("data", chunk => { stderr += chunk; });
    await new Promise(resolve => setTimeout(resolve, 500));
    child.stdin.write(`${JSON.stringify({ id: "p1", type: "prompt", message: "Start an explorer and wait for it." })}\n`);
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline && !events.some(event => event.type === "agent_settled")) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const widgets = events.filter(event => event.type === "extension_ui_request" && event.method === "setWidget" && event.widgetKey === "subagents");
    const texts = widgets.map(widget => (widget.widgetLines ?? []).join("\n"));
    const text = texts.at(-1) ?? "";
    assert.equal(events.some(event => event.type === "agent_settled"), true, stderr);
    assert.ok(texts.some(item => /grep login/.test(item)), text);
    assert.ok(texts.some(item => /auth\.service\.ts/.test(item)), text);
    assert.match(text, /explorer/);
    assert.match(text, /mock\/mock/);
    assert.match(text, /subagents \d+ completed/);
    assert.ok(text.split("\n").length <= 3, text);
  } finally {
    if (child && child.exitCode === null) {
      const closed = new Promise(resolve => child.once("close", resolve));
      child.kill("SIGTERM");
      await Promise.race([closed, new Promise(resolve => setTimeout(resolve, 2000))]);
    }
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
