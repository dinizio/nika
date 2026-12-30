import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evaluate } from "../evals/peca/run.mjs";

test("evaluation runner compares real Pi invocations using a mock provider", { timeout: 30000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "eval-integration-"));
  const server = createServer(async (req, res) => {
    for await (const _chunk of req) { /* Consume request. */ }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const chunk = { id: "mock", object: "chat.completion.chunk", created: 1, model: "mock", choices: [{ index: 0, delta: { role: "assistant", content: "OK" }, finish_reason: null }] };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    chunk.choices[0] = { index: 0, delta: {}, finish_reason: "stop" };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    res.end("data: [DONE]\n\n");
  });
  const previous = process.env.PI_CODING_AGENT_DIR;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const agent = join(dir, "agent"); await mkdir(agent);
    await writeFile(join(agent, "models.json"), JSON.stringify({ providers: { mock: { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, api: "openai-completions", apiKey: "local-test", models: [{ id: "mock" }] } } }));
    process.env.PI_CODING_AGENT_DIR = agent;
    const result = await evaluate([{ id: "feedback", prompt: "Your previous answer was wrong. Reply OK.", expectedContains: "OK" }], { provider: "mock", model: "mock", agentDir: agent });
    assert.equal(result.runs.length, 2);
    assert.ok(result.runs.every(run => run.completed && run.passed), JSON.stringify(result.runs));
  } finally {
    if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR; else process.env.PI_CODING_AGENT_DIR = previous;
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
