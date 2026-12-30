import { listMemories } from "./storage.ts";
import type { MemoryRecord, ScopedMemory } from "./types.ts";

const MAX_INJECTED = 20;

export function searchMemories(items: MemoryRecord[], query = ""): MemoryRecord[] {
  const terms = query.toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  if (!terms.length) return items;
  return items.filter(item => terms.some(term => item.text.toLocaleLowerCase().includes(term)));
}

function wordSet(text: string): Set<string> {
  return new Set(text.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
}

function scoreWords(item: Pick<MemoryRecord, "text" | "priority">, queryWords: Set<string>): number {
  const memoryWords = wordSet(item.text);
  const matches = [...queryWords].filter(word => memoryWords.has(word)).length;
  return item.priority + Math.min(matches, 5);
}

export function memoryScore(item: Pick<MemoryRecord, "text" | "priority">, query = ""): number {
  return scoreWords(item, wordSet(query));
}

export async function selectMemories(cwd: string, env?: NodeJS.ProcessEnv, query = ""): Promise<ScopedMemory[]> {
  const [global, project] = await Promise.all([listMemories(cwd, "global", env), listMemories(cwd, "project", env)]);
  const candidates: ScopedMemory[] = [
    ...global.map(item => ({ ...item, scope: "global" as const })),
    ...project.map(item => ({ ...item, scope: "project" as const })),
  ];
  const queryWords = wordSet(query);
  return candidates
    .map(item => ({ item, score: scoreWords(item, queryWords) }))
    .sort((a, b) => b.score - a.score || b.item.createdAt.localeCompare(a.item.createdAt))
    .slice(0, MAX_INJECTED)
    .map(entry => entry.item);
}
