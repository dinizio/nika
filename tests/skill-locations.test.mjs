import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

async function promptWith(cwd, agent, home = cwd) {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
    res.writeHead(200, { "content-type": "text/event-stream" });
    const chunk = { id: "mock", object: "chat.completion.chunk", created: 1, model: "mock", choices: [{ index: 0, delta: { role: "assistant", content: "OK" }, finish_reason: null }] };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    chunk.choices[0] = { index: 0, delta: {}, finish_reason: "stop" };
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    res.end("data: [DONE]\n\n");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  await writeFile(join(agent, "models.json"), JSON.stringify({ providers: { mock: { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, api: "openai-completions", apiKey: "local-test", models: [{ id: "mock" }] } } }));
  const args = ["--agent-dir", agent, "--provider", "mock", "--model", "mock", "--no-session", "--no-extensions", "--no-mcp", "-p", "Hello"];
  try {
    await new Promise((resolve, reject) => {
      const child = spawn("pi", args, { cwd, env: { ...process.env, HOME: home, XDG_STATE_HOME: join(cwd, "state") }, stdio: ["ignore", "ignore", "pipe"] });
      let stderr = "";
      child.stderr.on("data", chunk => { stderr += chunk; });
      child.on("close", code => code === 0 ? resolve() : reject(new Error(stderr)));
    });
  } finally {
    server.closeAllConnections();
    server.close();
  }
  return requests.join("\n");
}

test("Pi discovers project skills in .agents/skills, including symlinked ones", { timeout: 45000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "skills-location-"));
  try {
    const agent = join(dir, "agent"), project = join(dir, "project"), store = join(dir, "store-skill");
    await mkdir(agent, { recursive: true });
    await mkdir(join(project, ".agents", "skills"), { recursive: true });
    await mkdir(store, { recursive: true });
    await writeFile(join(store, "SKILL.md"), "---\nname: agents-directory-skill\ndescription: Skill in the agents directory used to verify skill discovery locations.\n---\n\nBody.\n");
    await symlink(store, join(project, ".agents", "skills", "agents-directory-skill"));
    const body = await promptWith(project, agent);
    assert.match(body, /agents-directory-skill/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Pi discovers the subagent lifecycle skill only when the package is enabled", { timeout: 45000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "subagents-skill-"));
  try {
    const agent = join(dir, "agent"), project = join(dir, "project");
    await mkdir(agent, { recursive: true });
    await mkdir(project, { recursive: true });
    const without = await promptWith(project, agent, dir);
    assert.doesNotMatch(without, /subagent-lifecycle/);
    await writeFile(join(agent, "settings.json"), JSON.stringify({ packages: [resolve("harness/plugins/subagents")] }));
    const withPackage = await promptWith(project, agent, dir);
    assert.match(withPackage, /subagent-lifecycle/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Pi discovers global skills in ~/.agents/skills, including symlinked ones", { timeout: 45000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "global-skills-location-"));
  try {
    const home = join(dir, "home"), agent = join(home, ".pi", "agent"), project = join(dir, "project"), store = join(dir, "store-skill");
    await mkdir(agent, { recursive: true });
    await mkdir(join(home, ".agents", "skills"), { recursive: true });
    await mkdir(project, { recursive: true });
    await mkdir(store, { recursive: true });
    await writeFile(join(store, "SKILL.md"), "---\nname: global-agents-skill\ndescription: Global skill in the agents directory used to verify skill discovery locations.\n---\n\nBody.\n");
    await symlink(store, join(home, ".agents", "skills", "global-agents-skill"));
    const body = await promptWith(project, agent, home);
    assert.match(body, /global-agents-skill/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
