import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const rules = readFileSync(new URL("../rules.md", import.meta.url), "utf8");
const roles = Object.fromEntries(["coordinator", "analyst", "architect", "designer", "developer", "explorer", "researcher", "tester", "reviewer", "planner", "implementer"].map(name => [
  name, readFileSync(new URL(`../agents/${name}.md`, import.meta.url), "utf8"),
]));
const MAX_TASK = 12000;
const MAX_RESULT = 24000;
const MAX_LINE = 2 * 1024 * 1024;
const MAX_AGENTS = 4;
const RUN_TIMEOUT = 180000;
const RPC_TIMEOUT = 15000;

const textResult = (text, details = {}) => ({ content: [{ type: "text", text }], details });
const textField = { type: "string", minLength: 1, maxLength: MAX_TASK };
const idField = { type: "string", minLength: 1, maxLength: 64 };
const schema = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });

export function createAgentManager({ launch = spawn, onUsage = () => {}, runTimeout = RUN_TIMEOUT } = {}) {
  const agents = new Map();
  function terminate(agent, status, error) {
    clearTimeout(agent.timer);
    agent.status = status;
    agent.error = error;
    for (const pending of agent.pending.values()) { clearTimeout(pending.timer); pending.reject(new Error(error || "Agent closed.")); }
    agent.pending.clear();
    if (agent.child && !agent.child.killed) {
      try { process.kill(-agent.child.pid, "SIGKILL"); } catch { agent.child.kill("SIGKILL"); }
    }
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
    if (event.type === "message_end" && event.message?.role === "assistant") {
      const message = event.message;
      agent.lastStopReason = message.stopReason;
      const text = (message.content ?? []).filter(part => part.type === "text").map(part => part.text).join("\n").trim();
      if (text) agent.result = text.length > MAX_RESULT ? `${text.slice(0, MAX_RESULT)}\n[Report truncated.]` : text;
      if (message.usage && message.provider && message.model) {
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
    }
  }
  function get(id) {
    const agent = agents.get(id);
    if (!agent) throw new Error("Unknown agent ID.");
    return agent;
  }
  function snapshot(agent) {
    return { id: agent.id, role: agent.role, status: agent.status, ...(agent.status === "completed" ? { result: agent.result } : {}), ...(agent.error ? { error: agent.error } : {}) };
  }
  async function startTurn(agent, task) {
    if (agent.status === "running") throw new Error("Agent is already running; wait before sending another task.");
    if (!["starting", "completed"].includes(agent.status)) throw new Error("Agent cannot receive another task.");
    agent.status = "running"; agent.result = ""; agent.error = undefined; agent.lastStopReason = undefined;
    agent.timer = setTimeout(() => terminate(agent, "failed", "Agent run exceeded its time limit."), runTimeout);
    try {
      const response = await command(agent, "prompt", { message: task });
      if (response?.disposition !== "started") throw new Error("Agent did not start the requested task.");
    } catch (error) { terminate(agent, "failed", error.message); throw error; }
  }
  return {
    async start({ role, task, model, cwd, signal }) {
      if (!Object.hasOwn(roles, role) || typeof task !== "string" || !task.trim() || task.length > MAX_TASK) throw new Error("Invalid role or task.");
      if (!model?.provider || !model?.id) throw new Error("No model is available for the subagent.");
      if (agents.size >= MAX_AGENTS) throw new Error("Agent limit reached. Close an agent first.");
      const tools = ["developer", "implementer"].includes(role) ? "read,bash,edit,write,grep,find,ls" : ["tester", "researcher"].includes(role) ? "read,bash,grep,find,ls" : "read,grep,find,ls";
      const writingRule = "For prose you write or revise, apply the unslop skill when available: be direct and specific, remove filler, and preserve meaning, evidence, quotations, and required style. Do not force prose editing onto unrelated tasks.";
      const args = ["--mode", "rpc", "--no-session", "--no-extensions", "--no-mcp", "--tools", tools, "--provider", model.provider, "--model", model.id, "--append-system-prompt", `${roles[role]}\n\n${writingRule}`];
      const child = launch("pi", args, { cwd, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
      const agent = { id: randomUUID(), role, status: "starting", child, pending: new Map(), buffer: "", result: "" };
      agents.set(agent.id, agent);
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
        return snapshot(agent);
      } catch (error) { terminate(agent, "failed", error.message); agents.delete(agent.id); throw error; }
      finally { signal?.removeEventListener("abort", abort); }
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
    close(id) { const agent = get(id); terminate(agent, "closed", "Agent closed."); agents.delete(id); },
    closeAll() { for (const agent of agents.values()) terminate(agent, "closed", "Session closed."); agents.clear(); },
  };
}

async function approveWrite(ctx, role, task, signal) {
  if (!["implementer", "developer", "tester", "researcher"].includes(role)) return;
  if (!ctx.hasUI) throw new Error("Shell-capable delegation requires interactive user approval.");
  const approved = await ctx.ui.confirm(`Allow ${role} subagent?`, `The agent can execute commands and change files in ${ctx.cwd}. It is not sandboxed.\n\nTask: ${task}`);
  if (!approved || signal?.aborted) throw new Error("Shell-capable delegation was not approved.");
}

export default function (pi) {
  const manager = createAgentManager({ onUsage: usage => pi.appendUsage(usage) });
  pi.on("before_agent_start", async event => { event.systemPromptOptions.sections.nika_subagents = rules; });
  pi.on("session_shutdown", async () => manager.closeAll());
  pi.registerTool({
    name: "nika_spawn_agent", label: "Start a Pi subagent",
    description: "Start an independent Pi agent and return its ID. Include relevant task context; agents do not receive the conversation. Shell-capable roles require approval.",
    parameters: schema({ role: { type: "string", enum: Object.keys(roles) }, task: textField }, ["role", "task"]),
    async execute(_id, params, signal, _update, ctx) {
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      await approveWrite(ctx, params.role, params.task, signal);
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const info = await manager.start({ ...params, cwd: ctx.cwd, model: ctx.model, signal });
      return textResult(JSON.stringify(info), info);
    },
  });
  pi.registerTool({
    name: "nika_agent_status", label: "Inspect Pi subagents",
    description: "Inspect one subagent or list all subagents and their status.",
    parameters: schema({ id: idField }, []),
    async execute(_id, params) { const info = params.id ? manager.status(params.id) : manager.list(); return textResult(JSON.stringify(info)); },
  });
  pi.registerTool({
    name: "nika_send_agent", label: "Send a follow-up to a Pi subagent",
    description: "Steer a running subagent or send a new task to a completed one, preserving its in-memory conversation. Shell-capable roles require approval.",
    parameters: schema({ id: idField, task: textField }, ["id", "task"]),
    async execute(_id, params, signal, _update, ctx) {
      const current = manager.status(params.id);
      await approveWrite(ctx, current.role, params.task, signal);
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const info = await manager.send(params.id, params.task);
      return textResult(JSON.stringify(info), info);
    },
  });
  pi.registerTool({
    name: "nika_wait_agent", label: "Wait for a Pi subagent",
    description: "Wait up to 60 seconds for one agent, then return its status and final report if completed.",
    parameters: schema({ id: idField, seconds: { type: "integer", minimum: 1, maximum: 60 } }, ["id"]),
    async execute(_id, params, signal) {
      const seconds = params.seconds ?? 30;
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 60) throw new Error("Invalid wait duration.");
      const deadline = Date.now() + seconds * 1000;
      let info = manager.status(params.id);
      while (info.status === "running" && Date.now() < deadline) {
        if (signal?.aborted) throw new Error("Wait cancelled; the agent continues running.");
        await new Promise(resolve => setTimeout(resolve, 200));
        info = manager.status(params.id);
      }
      return textResult(JSON.stringify(info), info);
    },
  });
  pi.registerTool({
    name: "nika_close_agent", label: "Close a Pi subagent",
    description: "Stop and remove a subagent, including a running one.",
    parameters: schema({ id: idField }, ["id"]),
    async execute(_id, params) { manager.close(params.id); return textResult("Agent closed."); },
  });
}
