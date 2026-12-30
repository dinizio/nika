import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { MemoryRecord, MemoryScope } from "./types.ts";

const MAX_TEXT = 1000;
const READ_CONCURRENCY = 32;

export function memoryDirectory(cwd: string, scope: MemoryScope, env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_STATE_HOME && env.XDG_STATE_HOME.startsWith("/")
    ? env.XDG_STATE_HOME
    : join(homedir(), ".local", "state");
  const project = createHash("sha256").update(resolve(cwd)).digest("hex");
  return join(base, "nika", "memory", scope === "global" ? "global" : project);
}

function isValidRecord(item: unknown, file: string): item is MemoryRecord {
  if (!item || typeof item !== "object") return false;
  const record = item as Partial<MemoryRecord>;
  const priority = record.priority;
  return record.id === file.slice(0, -5)
    && typeof record.text === "string"
    && record.text.length > 0
    && record.text.length <= MAX_TEXT
    && typeof record.createdAt === "string"
    && !Number.isNaN(Date.parse(record.createdAt))
    && typeof priority === "number"
    && Number.isInteger(priority)
    && priority >= 1
    && priority <= 5;
}

async function readMemoryFile(dir: string, file: string): Promise<MemoryRecord | undefined> {
  try {
    const item: unknown = JSON.parse(await readFile(join(dir, file), "utf8"));
    return isValidRecord(item, file) ? item : undefined;
  } catch (error) {
    if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

export async function listMemories(cwd: string, scope: MemoryScope, env?: NodeJS.ProcessEnv): Promise<MemoryRecord[]> {
  const dir = memoryDirectory(cwd, scope, env);
  let files: string[];
  try {
    files = await readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const candidates = files.sort().filter(file => /^[0-9a-f-]{36}\.json$/.test(file));
  const records: MemoryRecord[] = [];
  for (let index = 0; index < candidates.length; index += READ_CONCURRENCY) {
    const batch = await Promise.all(candidates.slice(index, index + READ_CONCURRENCY).map(file => readMemoryFile(dir, file)));
    for (const item of batch) if (item) records.push(item);
  }
  return records;
}

export async function addMemory(
  cwd: string,
  scope: MemoryScope,
  text: string,
  env?: NodeJS.ProcessEnv,
  metadata: Partial<MemoryRecord> = {},
): Promise<MemoryRecord> {
  text = text.trim();
  if (!text || text.length > MAX_TEXT) throw new Error(`Memory must contain between 1 and ${MAX_TEXT} characters.`);
  const dir = memoryDirectory(cwd, scope, env);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const item: MemoryRecord = { id: randomUUID(), text, priority: 3, createdAt: new Date().toISOString(), ...metadata };
  await writeFile(join(dir, `${item.id}.json`), JSON.stringify(item, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  return item;
}

export async function deleteMemory(cwd: string, scope: MemoryScope, id: string, env?: NodeJS.ProcessEnv): Promise<void> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new Error("Invalid ID: use the full ID shown by /memories.");
  await unlink(join(memoryDirectory(cwd, scope, env), `${id}.json`));
}

export async function setMemoryPriority(
  cwd: string,
  scope: MemoryScope,
  id: string,
  priority: number,
  env?: NodeJS.ProcessEnv,
): Promise<MemoryRecord> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new Error("Invalid ID: use the full ID shown by /memories.");
  if (!Number.isInteger(priority) || priority < 1 || priority > 5) throw new Error("Priority must be an integer from 1 to 5.");
  const dir = memoryDirectory(cwd, scope, env);
  const path = join(dir, `${id}.json`);
  const item = JSON.parse(await readFile(path, "utf8")) as MemoryRecord;
  if (item.id !== id) throw new Error("Invalid memory ID.");
  item.priority = priority;
  item.updatedAt = new Date().toISOString();
  await writeFile(path, JSON.stringify(item, null, 2) + "\n", { mode: 0o600 });
  return item;
}
