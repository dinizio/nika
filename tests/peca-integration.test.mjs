import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("Pi runs the PECA review once before settling", { timeout: 30000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "peca-integration-"));
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(JSON.parse(body));
    res.writeHead(200, { "content-type": "text/event-stream" });
    const data = { id: "mock", object: "chat.completion.chunk", created: 1, model: "mock", choices: [{ index: 0, delta: { role: "assistant", content: requests.length === 1 ? "Task completed." : "Task completed. No additional lesson." }, finish_reason: null }] };
    res.write(`data: ${JSON.stringify(data)}\n\n`);
    data.choices[0] = { index: 0, delta: {}, finish_reason: "stop" };
    res.write(`data: ${JSON.stringify(data)}\n\n`);
    res.end("data: [DONE]\n\n");
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const agent = join(dir, "agent");
    await mkdir(agent);
    await writeFile(join(agent, "models.json"), JSON.stringify({ providers: { mock: { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, api: "openai-completions", apiKey: "local-test", models: [{ id: "mock" }] } } }));
    const args = ["--agent-dir", agent, "--provider", "mock", "--model", "mock", "--no-session", "--no-extensions", "--no-skills", "--no-prompt-templates", "--no-mcp", "-e", resolve("harness/plugins/memory/extensions/memory.js"), "-e", resolve("harness/plugins/peca/extensions/peca.js"), "-p", "Your previous answer was wrong. Correct it."];
    const child = spawn("pi", args, { env: { ...process.env, HOME: dir, XDG_STATE_HOME: join(dir, "state") }, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    const code = await new Promise((resolve, reject) => { child.on("error", reject); child.on("close", resolve); });
    assert.equal(code, 0, stderr);
    assert.equal(requests.length, 2, `Expected one task response and one PECA review. stderr: ${stderr}`);
    assert.match(JSON.stringify(requests[1].messages), /PECA check/);
    assert.match(stdout, /Task completed/);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
