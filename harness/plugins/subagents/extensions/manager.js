import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { clipText, resultLabel, toolLabel } from "./display.js";

const roleNames = ["coordinator", "analyst", "architect", "designer", "developer", "explorer", "researcher", "tester", "reviewer", "planner", "implementer"];
export const roles = Object.fromEntries(roleNames.map(name => [name, readFileSync(new URL(`../agents/${name}.md`, import.meta.url), "utf8")]));
export const MAX_TASK = 12000;
const MAX_RESULT = 24000;
const MAX_LINE = 2 * 1024 * 1024;
const MAX_STEPS = 24;
const DEFAULT_MAX_AGENTS = 4;
const DEFAULT_RUN_TIMEOUT = 180000;
const RPC_TIMEOUT = 30000;
const TOOL_SETS = {
  read: ["read", "grep", "find", "ls"],
  shell: ["read", "bash", "grep", "find", "ls"],
  write: ["read", "bash", "edit", "write", "grep", "find", "ls"],
};

export function pluginConfigPath(env = process.env) {
  const base = env.XDG_CONFIG_HOME?.startsWith("/") ? env.XDG_CONFIG_HOME : join(homedir(), ".config");
  return join(base, "harness", "plugins.json");
}

export function readPluginConfig(env = process.env) {
  const path = pluginConfigPath(env);
  if (!existsSync(path)) return {};
  try { const value = JSON.parse(readFileSync(path, "utf8")); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
}

export function stateDirectory(env = process.env) {
  const base = env.XDG_STATE_HOME?.startsWith("/") ? env.XDG_STATE_HOME : join(homedir(), ".local", "state");
  return join(base, "harness", "subagents");
}

export function childModel(settings, role, parent) {
  return settings.roles[role]?.model ?? parent;
}

function holdsSlot(agent) {
  return agent.status !== "disconnected" && agent.status !== "closed";
}

export function createAgentManager({ launch = spawn, onUsage = () => {}, onChange = () => {}, stateDir = null, runTimeout = DEFAULT_RUN_TIMEOUT } = {}) {
  const agents = new Map();
  const settings = { maxAgents: DEFAULT_MAX_AGENTS, runTimeout, roles: {}, sandbox: false };
  const registryFile = stateDir ? join(stateDir, "agents.json") : null;
  function persist() {
    if (!registryFile) return;
    const records = [...agents.values()].filter(agent => agent.sessionFile).map(agent => ({
      id: agent.id, role: agent.role, sessionFile: agent.sessionFile, projectInstructions: agent.projectInstructions,
      model: agent.model, createdAt: agent.createdAt,
    }));
    for (const [id, record] of persisted) if (!records.some(item => item.id === id)) records.push(record);
    if (!records.length && !existsSync(registryFile)) return;
    mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    const temp = `${registryFile}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify({ version: 1, agents: records }, null, 2), { mode: 0o600 });
    renameSync(temp, registryFile);
  }
  const persisted = new Map();
  function loadPersisted() {
    if (!registryFile || !existsSync(registryFile)) return;
    try {
      const data = JSON.parse(readFileSync(registryFile, "utf8"));
      if (data.version !== 1 || !Array.isArray(data.agents)) return;
      for (const record of data.agents.slice(-50)) {
        if (!record || typeof record.id !== "string" || !Object.hasOwn(roles, record.role) || typeof record.sessionFile !== "string" || !existsSync(record.sessionFile)) continue;
        persisted.set(record.id, record);
        if (!agents.has(record.id)) agents.set(record.id, { ...record, status: "disconnected", pending: new Map(), steps: [], result: "", activity: "session available for resume" });
      }
    } catch { /* Ignore a corrupt registry; do not delete it. */ }
  }
  loadPersisted();
  function configure(config = {}) {
    if (Number.isInteger(config.maxAgents) && config.maxAgents >= 1 && config.maxAgents <= 16) settings.maxAgents = config.maxAgents;
    if (Number.isInteger(config.runTimeoutMs) && config.runTimeoutMs >= 1000 && config.runTimeoutMs <= 3600000) settings.runTimeout = config.runTimeoutMs;
    if (typeof config.sandbox === "boolean") settings.sandbox = config.sandbox;
    if (config.roles && typeof config.roles === "object") {
      for (const [role, value] of Object.entries(config.roles)) {
        if (!Object.hasOwn(roles, role) || !value || typeof value !== "object") continue;
        const checked = {};
        if (["read", "shell", "write"].includes(value.access)) checked.access = value.access;
        if (typeof value.provider === "string" && value.provider && typeof value.model === "string" && value.model) checked.model = { provider: value.provider, id: value.model };
        settings.roles[role] = checked;
      }
    }
  }
  function note(agent, step) {
    agent.steps.push(step);
    if (agent.steps.length > MAX_STEPS) agent.steps.shift();
    agent.activity = step;
    onChange();
  }
  function terminate(agent, status, error) {
    clearTimeout(agent.timer);
    agent.status = status;
    agent.error = error;
    for (const pending of agent.pending.values()) { clearTimeout(pending.timer); pending.reject(new Error(error || "Agent closed.")); }
    agent.pending.clear();
    if (agent.child && !agent.child.killed) {
      try { process.kill(-agent.child.pid, "SIGKILL"); } catch { agent.child.kill("SIGKILL"); }
    }
    if (agent.sandboxAgentDir && existsSync(agent.sandboxAgentDir)) {
      try { rmSync(agent.sandboxAgentDir, { recursive: true, force: true }); } catch { /* Best-effort temporary cleanup. */ }
    }
    onChange();
  }
  function command(agent, type, fields = {}) {
    if (!agent.child?.stdin?.writable) return Promise.reject(new Error("Agent process is not available."));
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        agent.pending.delete(id);
        terminate(agent, "failed", "Agent RPC timed out.");
        reject(new Error("Agent RPC timed out."));
      }, RPC_TIMEOUT);
      agent.pending.set(id, { resolve, reject, timer });
      agent.child.stdin.write(`${JSON.stringify({ id, type, ...fields })}\n`, error => {
        if (error && agent.pending.has(id)) {
          clearTimeout(timer); agent.pending.delete(id); reject(new Error("Could not send agent command."));
        }
      });
    });
  }
  function handle(agent, event) {
    if (event.type === "response" && event.id && agent.pending.has(event.id)) {
      const pending = agent.pending.get(event.id);
      agent.pending.delete(event.id); clearTimeout(pending.timer);
      if (event.success) pending.resolve(event.data); else pending.reject(new Error(`Agent rejected ${event.command || "request"}.`));
    }
    if (event.type === "tool_execution_start") note(agent, `→ ${toolLabel(event.toolName, event.args)}`);
    if (event.type === "tool_execution_end") note(agent, `  ${resultLabel(event.result, event.isError)}`);
    if (event.type === "message_end" && event.message?.role === "assistant") {
      const message = event.message;
      agent.lastStopReason = message.stopReason;
      const text = (message.content ?? []).filter(part => part.type === "text").map(part => part.text).join("\n").trim();
      if (text) {
        agent.result = text.length > MAX_RESULT ? `${text.slice(0, MAX_RESULT)}\n[Report truncated.]` : text;
        note(agent, clipText(text, 72));
      }
      if (message.usage && message.provider && message.model) {
        agent.usage = message.usage;
        try { onUsage({ kind: "subagent", provider: message.provider, model: message.model, usage: message.usage, note: agent.role }); } catch { /* Accounting must not stop the child. */ }
      }
    }
    if (event.type === "agent_settled") {
      clearTimeout(agent.timer);
      if (event.aborted || ["error", "aborted"].includes(agent.lastStopReason)) {
        agent.status = "failed"; agent.error = "Agent run failed or was aborted.";
      } else if (!agent.result) {
        agent.status = "failed"; agent.error = "Agent returned no final report.";
      } else { agent.status = "completed"; }
      onChange();
    }
  }
  function get(id) {
    const agent = agents.get(id);
    if (!agent) throw new Error("Unknown agent ID.");
    return agent;
  }
  function snapshot(agent) {
    return {
      id: agent.id, role: agent.role, status: agent.status, activity: agent.activity, steps: [...agent.steps],
      model: agent.model ? { provider: agent.model.provider, id: agent.model.id } : undefined,
      ...(agent.status === "completed" ? { result: agent.result } : {}),
      ...(agent.error ? { error: agent.error } : {}),
    };
  }
  function slots() {
    let used = 0;
    for (const agent of agents.values()) if (holdsSlot(agent)) used += 1;
    return { used, limit: settings.maxAgents };
  }
  async function startTurn(agent, task) {
    if (agent.status === "running") throw new Error("Agent is already running; wait before sending another task.");
    if (!["starting", "completed"].includes(agent.status)) throw new Error("Agent cannot receive another task.");
    agent.status = "running"; agent.result = ""; agent.error = undefined; agent.lastStopReason = undefined;
    note(agent, "starting");
    agent.timer = setTimeout(() => terminate(agent, "failed", "Agent run exceeded its time limit."), settings.runTimeout);
    try {
      const response = await command(agent, "prompt", { message: task });
      if (response?.disposition !== "started") throw new Error("Agent did not start the requested task.");
    } catch (error) { terminate(agent, "failed", error.message); throw error; }
  }
  async function spawnAgent({ id = randomUUID(), role, task, model, cwd, signal, projectInstructions = "", sessionFile, createdAt = new Date().toISOString() }) {
      if (!Object.hasOwn(roles, role) || typeof task !== "string" || !task.trim() || task.length > MAX_TASK) throw new Error("Invalid role or task.");
      const resolved = childModel(settings, role, model);
      if (!resolved?.provider || !resolved?.id) throw new Error("No model is available for the subagent.");
      const open = slots();
      if (open.used >= open.limit) throw new Error(`Agent limit reached (${open.used}/${open.limit}). Close an agent first.`);
      const override = settings.roles[role] ?? {};
      const access = override.access ?? (["developer", "implementer"].includes(role) ? "write" : ["tester", "researcher"].includes(role) ? "shell" : "read");
      const tools = TOOL_SETS[access].join(",");
      const writingRule = "For prose you write or revise, apply the unslop skill when available: be direct and specific, remove filler, and preserve meaning, evidence, quotations, and required style. Do not force prose editing onto unrelated tasks.";
      const args = ["--mode", "rpc", "--no-extensions", "--no-mcp", "--tools", tools, "--provider", resolved.provider, "--model", resolved.id, "--append-system-prompt", [roles[role], writingRule, projectInstructions].filter(Boolean).join("\n\n")];
      if (stateDir) {
        mkdirSync(stateDir, { recursive: true, mode: 0o700 });
        args.push("--session-dir", join(stateDir, "sessions"), "--name", `${role}-${id.slice(0, 8)}`);
        if (sessionFile) args.push("--session", sessionFile);
      } else args.push("--no-session");
      let binary = "pi";
      let commandArgs = args;
      let sandboxAgentDir;
      if (settings.sandbox) {
        if (process.platform !== "linux") throw new Error("The subagent sandbox currently supports Linux only.");
        if (!stateDir) throw new Error("The subagent sandbox requires a state directory.");
        sandboxAgentDir = join(stateDir, "sandbox", id);
        mkdirSync(sandboxAgentDir, { recursive: true, mode: 0o700 });
        const sourceAgentDir = process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
        for (const file of ["auth.json", "models.json", "settings.json"]) {
          const source = join(sourceAgentDir, file);
          if (existsSync(source)) { const target = join(sandboxAgentDir, file); copyFileSync(source, target); try { writeFileSync(target, readFileSync(target), { mode: 0o600 }); } catch { /* Preserve copied file if chmod is unavailable. */ } }
        }
        args.push("--agent-dir", sandboxAgentDir);
        binary = "bwrap";
        commandArgs = ["--die-with-parent", "--new-session", "--unshare-pid", "--unshare-ipc", "--unshare-uts", "--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp", "--bind", cwd, cwd, "--bind", stateDir, stateDir, "--chdir", cwd, "--", "pi", ...args];
      }
      const child = launch(binary, commandArgs, { cwd, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
      const agent = { id, role, status: "starting", child, pending: new Map(), buffer: "", result: "", activity: "starting", steps: [], projectInstructions, model: resolved, createdAt, sessionFile, sandboxAgentDir };
      agents.set(agent.id, agent);
      persist();
      onChange();
      const abort = () => terminate(agent, "failed", "Delegation cancelled.");
      if (signal?.aborted) abort(); else signal?.addEventListener("abort", abort, { once: true });
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", chunk => {
        agent.buffer += chunk;
        let pos;
        while ((pos = agent.buffer.indexOf("\n")) !== -1) {
          const line = agent.buffer.slice(0, pos).replace(/\r$/, ""); agent.buffer = agent.buffer.slice(pos + 1);
          if (line.length > MAX_LINE) { terminate(agent, "failed", "Agent output exceeded its limit."); return; }
          try { if (line) handle(agent, JSON.parse(line)); } catch { terminate(agent, "failed", "Agent returned invalid RPC output."); return; }
        }
        if (agent.buffer.length > MAX_LINE) terminate(agent, "failed", "Agent output exceeded its limit.");
      });
      child.stderr.on("data", () => {});
      child.on("error", () => terminate(agent, "failed", "Could not start agent process."));
      child.on("close", () => { if (!["closed", "failed"].includes(agent.status)) terminate(agent, "failed", "Agent process exited."); });
      try {
        if (signal?.aborted) throw new Error("Delegation cancelled.");
        await startTurn(agent, task);
        if (stateDir) {
          const state = await command(agent, "get_state").catch(() => null);
          if (typeof state?.sessionFile === "string") { agent.sessionFile = state.sessionFile; persist(); }
        }
        return snapshot(agent);
      } catch (error) { terminate(agent, "failed", error.message); agents.delete(agent.id); onChange(); throw error; }
      finally { signal?.removeEventListener("abort", abort); }
  }
  return {
    configure,
    resolveModel(role, parent) { return childModel(settings, role, parent); },
    slots,
    async start(options) { return spawnAgent(options); },
    async resume(id, { task, cwd, model, signal }) {
      const record = persisted.get(id) ?? get(id);
      if (!record.sessionFile || !existsSync(record.sessionFile)) throw new Error("No saved session is available for this agent.");
      if (agents.has(id)) {
        const existing = agents.get(id);
        if (existing.status !== "disconnected" && existing.status !== "failed" && existing.status !== "closed") throw new Error("Agent is already active.");
        terminate(existing, "closed", "Replaced by resumed session.");
        agents.delete(id);
      }
      return spawnAgent({ id, role: record.role, task, cwd, model, signal, projectInstructions: record.projectInstructions ?? "", sessionFile: record.sessionFile, createdAt: record.createdAt });
    },
    status(id) { return snapshot(get(id)); },
    list() { return [...agents.values()].map(snapshot); },
    async send(id, task) {
      if (typeof task !== "string" || !task.trim() || task.length > MAX_TASK) throw new Error("Invalid task.");
      const agent = get(id);
      if (agent.status === "running") await command(agent, "steer", { message: task });
      else await startTurn(agent, task);
      return snapshot(agent);
    },
    close(id) { const agent = get(id); terminate(agent, "closed", "Agent closed."); if (persisted.has(id)) { persisted.delete(id); persist(); } agents.delete(id); onChange(); },
    closeAll({ preserve = false } = {}) {
      for (const agent of agents.values()) {
        if (agent.sessionFile) persisted.set(agent.id, { id: agent.id, role: agent.role, sessionFile: agent.sessionFile, projectInstructions: agent.projectInstructions ?? "", model: agent.model, createdAt: agent.createdAt ?? new Date().toISOString() });
        terminate(agent, "closed", "Session closed.");
      }
      if (preserve) { for (const agent of agents.values()) { agent.status = "disconnected"; agent.error = undefined; agent.activity = "session available for resume"; } }
      else agents.clear();
      persist(); onChange();
    },
  };
}
