import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readServerNames } from "../harness/plugins/mcp-panel/extensions/mcp-panel.ts";

test("reads only server names without exposing configuration", async () => {
  const dir = await mkdtemp(join(tmpdir(), "mcp-panel-"));
  try {
    const file = join(dir, "mcp.json");
    await writeFile(file, JSON.stringify({ mcpServers: { doop: { env: { TOKEN: "secret" } }, disabled: { enabled: false } } }));
    assert.deepEqual(await readServerNames(file), ["doop", "disabled"]);
    assert.deepEqual(await readServerNames(join(dir, "missing.json")), []);
    await writeFile(file, "{bad secret");
    await assert.rejects(readServerNames(file), (error) => error.message === `Invalid MCP configuration: ${file}`);
    await writeFile(file, JSON.stringify({ mcpServers: [] }));
    await assert.rejects(readServerNames(file), /Invalid MCP configuration/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
