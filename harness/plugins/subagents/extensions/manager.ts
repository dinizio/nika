import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { UsageRecord } from "@earendil-works/pi-coding-agent";
import { clipText, resultLabel, toolLabel, type ToolResultLike } from "./display.ts";
import { boxedCommand } from "./sandbox.ts";
import { ROLE_NAMES, type AgentRole, type AgentSnapshot, type AgentStatus, type ModelRef } from "./types.ts";

export const roles: Record<AgentRole, string> = Object.fromEntries(
  ROLE_NAMES.map(name => [name, readFileSync(new URL(`../agents/${name}.md`, import.meta.url), "utf8")]),
) as Record<AgentRole, string>;

export const MAX_TASK = 12000;

const MAX_LINE = 2 * 1024 * 1024;
const DEFAULT_RUN_TIMEOUT = 180000;
const RPC_TIMEOUT = 30000;

const TOOL_SETS = {
  read: ["read", "grep", "find", "ls"],
  shell: ["read", "bash", "grep", "find", "ls"],
  write: ["read", "bash", "edit", "write", "grep", "find", "ls"],
} as const;

export type Access = keyof typeof TOOL_SETS;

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

interface RoleOverride {
  access?: Access;
  model?: ModelRef;
}

interface ManagerSettings {
  runTimeout: number;
  roles: Record<string, RoleOverride>;
  sandbox: boolean;
}

interface PendingCommand {
  resolve: (data: unknown) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface Agent {
  id: string;
  role: AgentRole;
  status: AgentStatus;
  activity: string;
  steps: string[];
  result: string;
  task: string;
  createdAt: string;
  pending: Map<string, PendingCommand>;
  buffer: string;
  model?: ModelRef;
  sessionFile?: string;
  projectInstructions?: string;
  error?: string;
  lastStopReason?: string;
  usage?: UsageRecord["usage"];
  child?: ChildProcess;
  timer?: NodeJS.Timeout;
  sandboxAgentDir?: string;
}

interface PersistedRecord {
  id: string;
  role: AgentRole;
  sessionFile: string;
  projectInstructions?: string;
  model?: ModelRef;
  task?: string;
  createdAt?: string;
}

interface RpcResponseEvent {
  type: "response";
  id?: string;
  success?: boolean;
  command?: string;
  data?: unknown;
}

interface RpcToolStartEvent {
  type: "tool_execution_start";
  toolName?: string;
  args?: Record<string, unknown>;
}

interface RpcToolEndEvent {
  type: "tool_execution_end";
  result?: ToolResultLike;
  isError?: boolean;
}

interface RpcMessageEndEvent {
  type: "message_end";
  message?: {
    role?: string;
    stopReason?: string;
    content?: Array<{ type?: string; text?: string }>;
    usage?: UsageRecord["usage"];
    provider?: string;
    model?: string;
  };
}

interface RpcSettledEvent {
  type: "agent_settled";
  aborted?: boolean;
}

type RpcEvent = RpcResponseEvent | RpcToolStartEvent | RpcToolEndEvent | RpcMessageEndEvent | RpcSettledEvent;

export type Launch = (command: string, args: readonly string[], options: SpawnOptions) => ChildProcess;

export interface AgentManagerOptions {
  launch?: Launch;
  onUsage?: (record: UsageRecord) => void;
  onChange?: () => void;
  stateDir?: string | null;
  runTimeout?: number;
}

export interface StartOptions {
  id?: string;
  role: string;
  task: string;
  model?: ModelRef;
  cwd: string;
  signal?: AbortSignal;
  projectInstructions?: string;
  sessionFile?: string;
  createdAt?: string;
}

export interface ResumeOptions {
  task: string;
  cwd: string;
  model?: ModelRef;
  signal?: AbortSignal;
}

export interface AgentManager {
  configure(config: SubagentPluginConfig): void;
  resolveModel(role: string, parent: ModelRef | undefined): ModelRef | undefined;
  start(options: StartOptions): Promise<AgentSnapshot>;
  resume(id: string, options: ResumeOptions): Promise<AgentSnapshot>;
  status(id: string): AgentSnapshot;
  list(): AgentSnapshot[];
  send(id: string, task: string): Promise<AgentSnapshot>;
  stop(id: string): void;
  close(id: string): void;
  closeAll(options?: { preserve?: boolean }): void;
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

function isModelRef(value: unknown): value is ModelRef {
  if (!value || typeof value !== "object") return false;
  const model = value as Partial<ModelRef>;
  return typeof model.provider === "string" && typeof model.id === "string";
}

function childModel(settings: ManagerSettings, role: string, parent: ModelRef | undefined): ModelRef | undefined {
  return settings.roles[role]?.model ?? parent;
}

export function createAgentManager({
  launch = spawn,
  onUsage = () => {},
  onChange = () => {},
  stateDir = null,
  runTimeout = DEFAULT_RUN_TIMEOUT,
}: AgentManagerOptions = {}): AgentManager {
  const agents = new Map<string, Agent>();
  const settings: ManagerSettings = { runTimeout, roles: {}, sandbox: false };
  const persisted = new Map<string, PersistedRecord>();
  const registryFile = stateDir ? join(stateDir, "agents.json") : null;

  function persist(): void {
    if (!registryFile || !stateDir) return;
    const records: PersistedRecord[] = [...agents.values()].filter(agent => agent.sessionFile).map(agent => ({
      id: agent.id,
      role: agent.role,
      sessionFile: agent.sessionFile as string,
      projectInstructions: agent.projectInstructions,
      model: agent.model,
      task: agent.task,
      createdAt: agent.createdAt,
    }));
    for (const [id, record] of persisted) if (!records.some(item => item.id === id)) records.push(record);
    if (!records.length && !existsSync(registryFile)) return;
    mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    const temp = `${registryFile}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify({ version: 1, agents: records }, null, 2), { mode: 0o600 });
    renameSync(temp, registryFile);
  }

  function loadPersisted(): void {
    if (!registryFile || !existsSync(registryFile)) return;
    try {
      const data: unknown = JSON.parse(readFileSync(registryFile, "utf8"));
      if (!data || typeof data !== "object") return;
      const parsed = data as { version?: unknown; agents?: unknown };
      if (parsed.version !== 1 || !Array.isArray(parsed.agents)) return;
      for (const raw of parsed.agents as unknown[]) {
        if (!raw || typeof raw !== "object") continue;
        const candidate = raw as Partial<PersistedRecord>;
        if (typeof candidate.id !== "string" || typeof candidate.role !== "string" || !Object.hasOwn(roles, candidate.role)) continue;
        if (typeof candidate.sessionFile !== "string" || !existsSync(candidate.sessionFile)) continue;
        const record: PersistedRecord = {
          id: candidate.id,
          role: candidate.role as AgentRole,
          sessionFile: candidate.sessionFile,
          projectInstructions: typeof candidate.projectInstructions === "string" ? candidate.projectInstructions : undefined,
          model: isModelRef(candidate.model) ? candidate.model : undefined,
          task: typeof candidate.task === "string" ? candidate.task : undefined,
          createdAt: typeof candidate.createdAt === "string" ? candidate.createdAt : new Date().toISOString(),
        };
        persisted.set(record.id, record);
        if (!agents.has(record.id)) {
          agents.set(record.id, {
            ...record,
            task: record.task ?? "",
            createdAt: record.createdAt ?? new Date().toISOString(),
            status: "disconnected",
            pending: new Map(),
            buffer: "",
            steps: [],
            result: "",
            activity: "session available for resume",
          });
        }
      }
    } catch {
      /* Ignore a corrupt registry; do not delete it. */
    }
  }

  loadPersisted();

  function configure(config: SubagentPluginConfig = {}): void {
    if (typeof config.runTimeoutMs === "number" && Number.isInteger(config.runTimeoutMs) && config.runTimeoutMs >= 1000 && config.runTimeoutMs <= 3600000) settings.runTimeout = config.runTimeoutMs;
    if (typeof config.sandbox === "boolean") settings.sandbox = config.sandbox;
    if (config.roles && typeof config.roles === "object") {
      for (const [role, value] of Object.entries(config.roles)) {
        if (!Object.hasOwn(roles, role) || !value || typeof value !== "object") continue;
        const checked: RoleOverride = {};
        if (typeof value.access === "string" && value.access in TOOL_SETS) checked.access = value.access as Access;
        if (typeof value.provider === "string" && value.provider && typeof value.model === "string" && value.model) {
          checked.model = { provider: value.provider, id: value.model };
        }
        settings.roles[role] = checked;
      }
    }
  }

  function note(agent: Agent, step: string): void {
    agent.steps.push(step);
    agent.activity = step;
    onChange();
  }

  function terminate(agent: Agent, status: AgentStatus, error?: string): void {
    if (agent.timer) clearTimeout(agent.timer);
    agent.status = status;
    agent.error = error;
    for (const pending of agent.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error(error || "Agent closed."));
    }
    agent.pending.clear();
    const child = agent.child;
    if (child && !child.killed) {
      try {
        if (child.pid) process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }
    if (agent.sandboxAgentDir && existsSync(agent.sandboxAgentDir)) {
      try {
        rmSync(agent.sandboxAgentDir, { recursive: true, force: true });
      } catch {
        /* Best-effort temporary cleanup. */
      }
    }
    onChange();
  }

  function command(agent: Agent, type: string, fields: Record<string, unknown> = {}): Promise<unknown> {
    const stdin = agent.child?.stdin;
    if (!stdin?.writable) return Promise.reject(new Error("Agent process is not available."));
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        agent.pending.delete(id);
        terminate(agent, "failed", "Agent RPC timed out.");
        reject(new Error("Agent RPC timed out."));
      }, RPC_TIMEOUT);
      agent.pending.set(id, { resolve, reject, timer });
      stdin.write(`${JSON.stringify({ id, type, ...fields })}\n`, error => {
        if (error && agent.pending.has(id)) {
          clearTimeout(timer);
          agent.pending.delete(id);
          reject(new Error("Could not send agent command."));
        }
      });
    });
  }

  function handle(agent: Agent, event: RpcEvent): void {
    if (event.type === "response" && event.id && agent.pending.has(event.id)) {
      const pending = agent.pending.get(event.id);
      if (!pending) return;
      agent.pending.delete(event.id);
      clearTimeout(pending.timer);
      if (event.success) pending.resolve(event.data);
      else pending.reject(new Error(`Agent rejected ${event.command || "request"}.`));
    }
    if (event.type === "tool_execution_start") note(agent, `→ ${toolLabel(event.toolName ?? "", event.args ?? {})}`);
    if (event.type === "tool_execution_end") note(agent, `  ${resultLabel(event.result, Boolean(event.isError))}`);
    if (event.type === "message_end" && event.message?.role === "assistant") {
      const message = event.message;
      agent.lastStopReason = message.stopReason;
      const text = (message.content ?? []).filter(part => part.type === "text").map(part => part.text ?? "").join("\n").trim();
      if (text) {
        agent.result = text;
        note(agent, clipText(text, 72));
      }
      if (message.usage && message.provider && message.model) {
        agent.usage = message.usage;
        try {
          onUsage({ kind: "subagent", provider: message.provider, model: message.model, usage: message.usage, note: agent.role });
        } catch {
          /* Accounting must not stop the child. */
        }
      }
    }
    if (event.type === "agent_settled") {
      if (agent.timer) clearTimeout(agent.timer);
      if (event.aborted || ["error", "aborted"].includes(agent.lastStopReason ?? "")) {
        agent.status = "failed";
        agent.error = "Agent run failed or was aborted.";
      } else if (!agent.result) {
        agent.status = "failed";
        agent.error = "Agent returned no final report.";
      } else {
        agent.status = "completed";
      }
      onChange();
    }
  }

  function get(id: string): Agent {
    const agent = agents.get(id);
    if (!agent) throw new Error("Unknown agent ID.");
    return agent;
  }

  function snapshot(agent: Agent): AgentSnapshot {
    return {
      id: agent.id,
      role: agent.role,
      status: agent.status,
      activity: agent.activity,
      steps: [...agent.steps],
      task: agent.task,
      createdAt: agent.createdAt,
      ...(agent.model ? { model: { provider: agent.model.provider, id: agent.model.id } } : {}),
      ...(agent.result ? { result: agent.result } : {}),
      ...(agent.error ? { error: agent.error } : {}),
    };
  }

  function isDisconnected(agent: Agent): boolean {
    return agent.status === "disconnected";
  }

  async function startTurn(agent: Agent, task: string): Promise<void> {
    if (agent.status === "running") throw new Error("Agent is already running; wait before sending another task.");
    if (agent.status !== "starting" && agent.status !== "completed") throw new Error("Agent cannot receive another task.");
    agent.status = "running";
    agent.result = "";
    agent.error = undefined;
    agent.lastStopReason = undefined;
    note(agent, "starting");
    agent.timer = setTimeout(() => terminate(agent, "failed", "Agent run exceeded its time limit."), settings.runTimeout);
    try {
      const response = await command(agent, "prompt", { message: task });
      const disposition = (response as { disposition?: string } | null)?.disposition;
      if (disposition !== "started") throw new Error("Agent did not start the requested task.");
    } catch (error) {
      if (!isDisconnected(agent)) terminate(agent, "failed", (error as Error).message);
      throw error;
    }
  }

  async function spawnAgent(options: StartOptions): Promise<AgentSnapshot> {
    const { id = randomUUID(), role, task, model, cwd, signal, projectInstructions = "", sessionFile, createdAt = new Date().toISOString() } = options;
    if (!Object.hasOwn(roles, role) || typeof task !== "string" || !task.trim() || task.length > MAX_TASK) throw new Error("Invalid role or task.");
    const resolved = childModel(settings, role, model);
    if (!resolved?.provider || !resolved?.id) throw new Error("No model is available for the subagent.");
    const override = settings.roles[role] ?? {};
    const access: Access = override.access ?? (["developer", "implementer"].includes(role) ? "write" : ["tester", "researcher"].includes(role) ? "shell" : "read");
    const tools = TOOL_SETS[access].join(",");
    const childModelRef: ModelRef = { provider: resolved.provider, id: resolved.id };
    const writingRule = "For prose you write or revise, apply the unslop skill when available: be direct and specific, remove filler, and preserve meaning, evidence, quotations, and required style. Do not force prose editing onto unrelated tasks.";
    const piArgs = [
      "--mode", "rpc",
      "--no-extensions",
      "--no-mcp",
      "--tools", tools,
      "--provider", childModelRef.provider,
      "--model", childModelRef.id,
      "--append-system-prompt", [roles[role as AgentRole], writingRule, projectInstructions].filter(Boolean).join("\n\n"),
    ];
    if (stateDir) {
      mkdirSync(stateDir, { recursive: true, mode: 0o700 });
      piArgs.push("--session-dir", join(stateDir, "sessions"), "--name", `${role}-${id.slice(0, 8)}`);
      if (sessionFile) piArgs.push("--session", sessionFile);
    } else {
      piArgs.push("--no-session");
    }
    const commandSpec = boxedCommand(piArgs, { id, cwd, stateDir, sandbox: settings.sandbox });
    const child = launch(commandSpec.binary, commandSpec.args, {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    const agent: Agent = {
      id,
      role: role as AgentRole,
      status: "starting",
      child,
      pending: new Map(),
      buffer: "",
      result: "",
      activity: "starting",
      steps: [],
      task,
      projectInstructions,
      model: childModelRef,
      createdAt,
      sessionFile,
      sandboxAgentDir: commandSpec.sandboxAgentDir,
    };
    agents.set(agent.id, agent);
    persist();
    onChange();
    const abort = () => terminate(agent, "failed", "Delegation cancelled.");
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      agent.buffer += chunk;
      let pos: number;
      while ((pos = agent.buffer.indexOf("\n")) !== -1) {
        const line = agent.buffer.slice(0, pos).replace(/\r$/, "");
        agent.buffer = agent.buffer.slice(pos + 1);
        if (line.length > MAX_LINE) {
          terminate(agent, "failed", "Agent output exceeded its limit.");
          return;
        }
        try {
          if (line) handle(agent, JSON.parse(line) as RpcEvent);
        } catch {
          terminate(agent, "failed", "Agent returned invalid RPC output.");
          return;
        }
      }
      if (agent.buffer.length > MAX_LINE) terminate(agent, "failed", "Agent output exceeded its limit.");
    });
    child.stderr?.on("data", () => {});
    child.on("error", () => terminate(agent, "failed", "Could not start agent process."));
    child.on("close", () => {
      if (!["disconnected", "closed", "failed"].includes(agent.status)) terminate(agent, "failed", "Agent process exited.");
    });
    try {
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      await startTurn(agent, task);
      if (stateDir) {
        const state = (await command(agent, "get_state").catch(() => null)) as { sessionFile?: unknown } | null;
        if (typeof state?.sessionFile === "string") {
          agent.sessionFile = state.sessionFile;
          persist();
        }
      }
      return snapshot(agent);
    } catch (error) {
      if (!isDisconnected(agent)) {
        terminate(agent, "failed", (error as Error).message);
        agents.delete(agent.id);
        onChange();
      }
      throw error;
    } finally {
      signal?.removeEventListener("abort", abort);
    }
  }

  return {
    configure,
    resolveModel(role, parent) {
      return childModel(settings, role, parent);
    },
    async start(options) {
      return spawnAgent(options);
    },
    async resume(id, { task, cwd, model, signal }) {
      const record: PersistedRecord | Agent = persisted.get(id) ?? get(id);
      if (!record.sessionFile || !existsSync(record.sessionFile)) throw new Error("No saved session is available for this agent.");
      if (agents.has(id)) {
        const existing = agents.get(id) as Agent;
        if (existing.status !== "disconnected" && existing.status !== "failed" && existing.status !== "closed") throw new Error("Agent is already active.");
        terminate(existing, "closed", "Replaced by resumed session.");
        agents.delete(id);
      }
      return spawnAgent({
        id,
        role: record.role,
        task,
        cwd,
        model,
        signal,
        projectInstructions: record.projectInstructions ?? "",
        sessionFile: record.sessionFile,
        createdAt: record.createdAt,
      });
    },
    status(id) {
      return snapshot(get(id));
    },
    list() {
      return [...agents.values()].map(snapshot);
    },
    async send(id, task) {
      if (typeof task !== "string" || !task.trim() || task.length > MAX_TASK) throw new Error("Invalid task.");
      const agent = get(id);
      if (agent.status === "disconnected" || agent.status === "closed") throw new Error("Agent is stopped; resume it instead.");
      if (agent.status === "running") await command(agent, "steer", { message: task });
      else await startTurn(agent, task);
      return snapshot(agent);
    },
    stop(id) {
      const agent = get(id);
      if (agent.status === "disconnected") return;
      if (agent.sessionFile) {
        persisted.set(agent.id, {
          id: agent.id,
          role: agent.role,
          sessionFile: agent.sessionFile,
          projectInstructions: agent.projectInstructions ?? "",
          model: agent.model,
          task: agent.task,
          createdAt: agent.createdAt,
        });
      }
      terminate(agent, "disconnected");
      agent.activity = "stopped · session available to resume";
      agent.error = undefined;
      persist();
      onChange();
    },
    close(id) {
      const agent = get(id);
      terminate(agent, "closed", "Agent closed.");
      if (persisted.has(id)) {
        persisted.delete(id);
        persist();
      }
      agents.delete(id);
      onChange();
    },
    closeAll({ preserve = false } = {}) {
      for (const agent of agents.values()) {
        if (agent.sessionFile) {
          persisted.set(agent.id, {
            id: agent.id,
            role: agent.role,
            sessionFile: agent.sessionFile,
            projectInstructions: agent.projectInstructions ?? "",
            model: agent.model,
            task: agent.task,
            createdAt: agent.createdAt ?? new Date().toISOString(),
          });
        }
        terminate(agent, "closed", "Session closed.");
      }
      if (preserve) {
        for (const agent of agents.values()) {
          agent.status = "disconnected";
          agent.error = undefined;
          agent.activity = "session available for resume";
        }
      } else {
        agents.clear();
      }
      persist();
      onChange();
    },
  };
}
