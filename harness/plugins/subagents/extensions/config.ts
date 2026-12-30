import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Access } from "./manager.ts";

export interface SubagentRoleConfig {
  access?: Access;
  provider?: string;
  model?: string;
}

export interface SubagentPluginConfig {
  runTimeoutMs?: number;
  sandbox?: boolean;
  roles?: Record<string, SubagentRoleConfig>;
}

export function pluginConfigPath(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_CONFIG_HOME?.startsWith("/") ? env.XDG_CONFIG_HOME : join(homedir(), ".config");
  return join(base, "harness", "plugins.json");
}

export function readPluginConfig(env: NodeJS.ProcessEnv = process.env): Record<string, unknown> {
  const path = pluginConfigPath(env);
  if (!existsSync(path)) return {};
  try {
    const value: unknown = JSON.parse(readFileSync(path, "utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function stateDirectory(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_STATE_HOME?.startsWith("/") ? env.XDG_STATE_HOME : join(homedir(), ".local", "state");
  return join(base, "harness", "subagents");
}
