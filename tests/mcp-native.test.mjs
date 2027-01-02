import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const server = `
import readline from 'node:readline';
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const request = JSON.parse(line);
  if (request.id === undefined) return;
  const result = request.method === 'initialize'
    ? { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1' } }
    : request.method === 'tools/list' ? { tools: [{ name: 'hello', description: 'Test tool', inputSchema: { type: 'object', properties: {} } }] }
    : {};
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\\n');
});
`;

test("native MCP connects to a configured server and discovers its tool", { timeout: 30000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "nika-mcp-"));
  try {
    const agent = join(dir, "agent");
    await mkdir(agent);
    await writeFile(join(dir, "server.mjs"), server);
    await writeFile(join(agent, "mcp.json"), JSON.stringify({ mcpServers: { fixture: { command: process.execPath, args: [join(dir, "server.mjs")] } } }));
    const result = await new Promise((resolve, reject) => {
      const child = spawn("pi", ["mcp", "list", "--json"], { cwd: dir, env: { ...process.env, HOME: dir, PI_CODING_AGENT_DIR: agent }, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "", stderr = "";
      child.stdout.on("data", (data) => stdout += data);
      child.stderr.on("data", (data) => stderr += data);
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, stdout, stderr }));
    });
    assert.equal(result.code, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.servers[0].name, "fixture");
    assert.equal(output.servers[0].state, "connected");
    assert.ok(output.servers[0].tools.some((tool) => (typeof tool === "string" ? tool : tool.name) === "hello"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("packaged Tailscale MCP connects without replacing existing configuration", { timeout: 30000, skip: !process.env.NIKA_TAILSCALE_MCP_BIN }, async () => {
  const dir = await mkdtemp(join(tmpdir(), "nika-tailscale-mcp-"));
  try {
    const agent = join(dir, "agent");
    await mkdir(agent);
    await writeFile(join(agent, "mcp.json"), JSON.stringify({ custom: { preserved: true }, mcpServers: { other: { command: "unused", enabled: false } } }));
    const env = { PATH: process.env.PATH, HOME: dir, PI_CODING_AGENT_DIR: agent, TAILSCALE_API_KEY: "tskey-api-fixture" };
    const run = (args) => new Promise((resolve, reject) => {
      const child = spawn("pi", args, { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "", stderr = "";
      child.stdout.on("data", (data) => stdout += data);
      child.stderr.on("data", (data) => stderr += data);
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, stdout, stderr }));
    });
    const added = await run(["mcp", "add", "tailscale", "--env", "TAILSCALE_ALLOWED_TOOL_RISK=read", "--", process.env.NIKA_TAILSCALE_MCP_BIN]);
    assert.equal(added.code, 0, added.stderr);
    const config = JSON.parse(await readFile(join(agent, "mcp.json"), "utf8"));
    assert.deepEqual(config.custom, { preserved: true });
    assert.equal(config.mcpServers.other.enabled, false);
    assert.equal(config.mcpServers.tailscale.env.TAILSCALE_ALLOWED_TOOL_RISK, "read");
    const listed = await run(["mcp", "list", "--json"]);
    assert.equal(listed.code, 0, listed.stderr);
    const server = JSON.parse(listed.stdout).servers.find((entry) => entry.name === "tailscale");
    assert.equal(server.state, "connected");
    assert.ok(server.tools.some((tool) => (typeof tool === "string" ? tool : tool.name) === "list_devices"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("harness does not disable built-in MCP or replace its command", async () => {
  const module = await readFile(new URL("../modules/home.nix", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../harness/plugins/mcp-config/package.json", import.meta.url), "utf8"));
  assert.doesNotMatch(module, /-builtin:mcp/);
  assert.match(module, /\+builtin:mcp/);
  assert.deepEqual(manifest.pi.extensions ?? [], []);
});
