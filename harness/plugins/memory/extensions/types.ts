export type MemoryScope = "global" | "project";

export interface MemoryRecord {
  id: string;
  text: string;
  priority: number;
  createdAt: string;
  updatedAt?: string;
  scope?: MemoryScope;
  source?: string;
  evidence?: string;
  status?: string;
  expected?: string;
  observed?: string;
  cause?: string;
  verification?: string;
}

export interface ScopedMemory extends MemoryRecord {
  scope: MemoryScope;
}
