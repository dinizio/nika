import { CONFIG_DIR_NAME, getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function readServerNames(path: string): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw new Error(`Cannot read ${path}`);
  }
  try {
    const config = JSON.parse(text);
    if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error();
    const servers = config.mcpServers;
    if (servers === undefined) return [];
    if (!servers || typeof servers !== "object" || Array.isArray(servers)) throw new Error();
    return Object.keys(servers).filter((name) => /^[a-zA-Z0-9_-]+$/.test(name));
  } catch {
    throw new Error(`Invalid MCP configuration: ${path}`);
  }
}

export default function mcpPanel(pi: ExtensionAPI) {
  pi.registerCommand("mcp", {
    description: "Show configured MCP servers (read-only)",
    handler: async (_args, ctx) => {
      if (!ctx.hasUI) return;
      const files = [
        join(getAgentDir(), "mcp-adapter.json"),
        join(getAgentDir(), "mcp.json"),
        ...(ctx.isProjectTrusted() ? [join(ctx.cwd, CONFIG_DIR_NAME, "mcp.json"), join(ctx.cwd, CONFIG_DIR_NAME, "mcp-adapter.json")] : []),
      ];
      const rows: string[] = [];
      for (const file of files) {
        try {
          for (const name of await readServerNames(file)) rows.push(`${name}  —  ${file}`);
        } catch (error) {
          ctx.ui.notify(error instanceof Error ? error.message : "Unable to read MCP configuration", "error");
        }
      }
      if (!rows.length) rows.push("No servers found in the supported configuration files");
      await ctx.ui.select("MCP servers · configured only, connection not checked", rows);
    },
  });
}
