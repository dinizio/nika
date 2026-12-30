export const ROLE_NAMES = [
  "coordinator",
  "analyst",
  "architect",
  "designer",
  "developer",
  "explorer",
  "researcher",
  "tester",
  "reviewer",
  "planner",
  "implementer",
] as const;

export type AgentRole = (typeof ROLE_NAMES)[number];

export type AgentStatus = "starting" | "running" | "completed" | "failed" | "closed" | "disconnected";

export interface ModelRef {
  provider: string;
  id: string;
}

export interface AgentView {
  id: string;
  role: string;
  status: string;
  model?: ModelRef;
  activity?: string;
  error?: string;
  result?: string;
  steps?: string[];
  task?: string;
  createdAt?: string;
}

export interface AgentSnapshot {
  id: string;
  role: AgentRole;
  status: AgentStatus;
  activity: string;
  steps: string[];
  task: string;
  createdAt: string;
  model?: ModelRef;
  result?: string;
  error?: string;
}
