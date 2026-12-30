import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

async function run(args, cwd, env) {
  const child = spawn("pi", args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  child.stdout.resume();
  child.stderr.on("data", chunk => { stderr += chunk; });
  const timer = setTimeout(() => child.kill("SIGKILL"), 15000);
  try {
    const code = await new Promise((resolve, reject) => { child.on("error", reject); child.on("close", resolve); });
    assert.equal(code, 0, stderr);
  } finally { clearTimeout(timer); }
}

test("Pi injects trusted project rules and withholds them without trust", { timeout: 45000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "rules-integration-"));
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(JSON.parse(body));
    res.writeHead(200, { "content-type": "text/event-stream" });
    const chunk = { id: "mock", object: "chat.completion.chunk", created: 1, model: "mock", choices: [{ index: 0, delta: { role: "assistant", content: "OK" }, finish_reason: null }] };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    chunk.choices[0] = { index: 0, delta: {}, finish_reason: "stop" };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    res.end("data: [DONE]\n\n");
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const agent = join(dir, "agent"), project = join(dir, "project");
    await mkdir(agent); await mkdir(join(project, ".agents/rules"), { recursive: true });
    await mkdir(join(project, ".pi"));
    await writeFile(join(project, ".pi/settings.json"), "{}");
    await writeFile(join(project, ".agents/rules/required.md"), "Always follow the violet rule.");
    await writeFile(join(agent, "models.json"), JSON.stringify({ providers: { mock: { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, api: "openai-completions", apiKey: "local-test", models: [{ id: "mock" }] } } }));
    const args = ["--agent-dir", agent, "--provider", "mock", "--model", "mock", "--no-session", "--no-extensions", "--no-skills", "--no-mcp", "-e", resolve("harness/plugins/rules/extensions/rules.ts")];
    const env = { ...process.env, HOME: dir, XDG_STATE_HOME: join(dir, "state") };
    await run([...args, "--approve", "-p", "Hello"], project, env);
    await run([...args, "--no-approve", "-p", "Hello"], project, env);
    assert.equal(requests.length, 2);
    assert.match(JSON.stringify(requests[0].messages), /Always follow the violet rule/);
    assert.doesNotMatch(JSON.stringify(requests[1].messages), /Always follow the violet rule/);
    assert.match(JSON.stringify(requests[1].messages), /Project rules require Pi project trust/);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
