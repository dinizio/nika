import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROLE_NAMES, type AgentRole, type ModelRef } from "./types.ts";

export interface PersistedRecord {
  id: string;
  role: AgentRole;
  sessionFile: string;
  projectInstructions?: string;
  model?: ModelRef;
  task?: string;
  createdAt?: string;
}

function isModelRef(value: unknown): value is ModelRef {
  if (!value || typeof value !== "object") return false;
  const model = value as Partial<ModelRef>;
  return typeof model.provider === "string" && typeof model.id === "string";
}

export function readRegistry(stateDir: string | null): PersistedRecord[] {
  const file = stateDir && join(stateDir, "agents.json");
  if (!file || !existsSync(file)) return [];
  try {
    const data: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!data || typeof data !== "object") return [];
    const parsed = data as { version?: unknown; agents?: unknown };
    if (parsed.version !== 1 || !Array.isArray(parsed.agents)) return [];
    const records: PersistedRecord[] = [];
    for (const raw of parsed.agents as unknown[]) {
      if (!raw || typeof raw !== "object") continue;
      const candidate = raw as Partial<PersistedRecord>;
      if (typeof candidate.id !== "string" || typeof candidate.role !== "string" || !ROLE_NAMES.includes(candidate.role)) continue;
      if (typeof candidate.sessionFile !== "string" || !existsSync(candidate.sessionFile)) continue;
      records.push({
        id: candidate.id,
        role: candidate.role,
        sessionFile: candidate.sessionFile,
        projectInstructions: typeof candidate.projectInstructions === "string" ? candidate.projectInstructions : undefined,
        model: isModelRef(candidate.model) ? candidate.model : undefined,
        task: typeof candidate.task === "string" ? candidate.task : undefined,
        createdAt: typeof candidate.createdAt === "string" ? candidate.createdAt : new Date().toISOString(),
      });
    }
    return records;
  } catch {
    return [];
  }
}

export function writeRegistry(stateDir: string | null, records: PersistedRecord[]): void {
  if (!stateDir) return;
  const file = join(stateDir, "agents.json");
  if (!records.length && !existsSync(file)) return;
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify({ version: 1, agents: records }, null, 2), { mode: 0o600 });
  renameSync(temp, file);
}
