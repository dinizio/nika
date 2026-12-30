import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

export interface VerifierConfig {
  command: string;
  args: string[];
  timeout: number;
  parallel?: boolean;
}

export type VerifierMap = Record<string, VerifierConfig>;

export function verifierConfigPath(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_CONFIG_HOME?.startsWith("/") ? env.XDG_CONFIG_HOME : join(homedir(), ".config");
  return join(base, "harness", "verifiers.json");
}

export function learningDirectory(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_STATE_HOME?.startsWith("/") ? env.XDG_STATE_HOME : join(homedir(), ".local", "state");
  return join(base, "harness", "learning");
}

export function learningFile(lesson: string, cwd: string, env: NodeJS.ProcessEnv = process.env): string {
  const key = createHash("sha256").update(`${cwd}\0${lesson}`).digest("hex");
  return join(learningDirectory(env), `${key}.json`);
}
