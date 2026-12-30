import { readFileSync } from "node:fs";
import type {
  AgentToolResult,
  ExtensionAPI,
  ExtensionContext,
  Theme,
  ToolRenderResultOptions,
  UsageRecord,
} from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { pluginConfigPath, readPluginConfig, stateDirectory, type SubagentPluginConfig } from "./config.ts";
import {
  clipLine,
  clipText,
  formatAgentLine,
  formatAgentList,
  formatAgentReport,
  formatAgentWidget,
  modelLabel,
  toolView,
  widgetView,
} from "./display.ts";
import {
  createAgentManager,
  MAX_TASK,
  roles,
  type AgentManager,
  type Access,
} from "./manager.ts";
import { SubagentsPanel, type PanelAction } from "./panel.ts";
import { ROLE_NAMES, type AgentSnapshot, type AgentView, type ModelRef } from "./types.ts";

const rules = readFileSync(new URL("../rules.md", import.meta.url), "utf8");

export {
  clipText,
  createAgentManager,
  formatAgentLine,
  formatAgentReport,
  formatAgentWidget,
  modelLabel,
  pluginConfigPath,
  readPluginConfig,
  stateDirectory,
  SubagentsPanel,
};
export type { PanelAction };
export type { AgentSnapshot, ModelRef };

function textResult<TDetails>(text: string, details: TDetails): AgentToolResult<TDetails> {
  return { content: [{ type: "text", text }], details };
}

const roleSchema = Type.Enum([...ROLE_NAMES]);
const textField = Type.String({ minLength: 1, maxLength: MAX_TASK });
const idField = Type.String({ minLength: 1, maxLength: 64 });
const noExtra = { additionalProperties: false } as const;

const spawnParameters = Type.Object({ role: roleSchema, task: textField }, noExtra);
const statusParameters = Type.Object({ id: Type.Optional(idField) }, noExtra);
const sendParameters = Type.Object({ id: idField, task: textField }, noExtra);
const resumeParameters = Type.Object({ id: idField, task: textField }, noExtra);
const waitParameters = Type.Object({ id: idField, seconds: Type.Optional(Type.Integer({ minimum: 1, maximum: 60 })) }, noExtra);
const closeParameters = Type.Object({ id: idField }, noExtra);

function renderCall(label: string) {
  return (args: { role?: string; task?: string; id?: string }, theme: Theme): Component =>
    toolView(width => {
      const role = args.role ? theme.fg("accent", args.role) : "";
      const task = args.task
        ? theme.fg("dim", clipText(args.task, Math.max(12, width - label.length - (args.role?.length ?? 0) - 4)))
        : "";
      return [[theme.fg("toolTitle", label), role, task].filter(Boolean).join(" ")];
    });
}

function renderResult(result: AgentToolResult<unknown>, options: ToolRenderResultOptions, theme: Theme): Component {
  const details = result.details;
  return toolView(width => {
    if (Array.isArray(details)) {
      const agents = details as AgentView[];
      if (!agents.length) return [theme.fg("dim", "No subagents.")];
      return agents.slice(0, options.expanded ? agents.length : 6).map(agent => theme.fg("dim", formatAgentLine(agent, width)));
    }
    const agent = details as Partial<AgentSnapshot> | undefined;
    if (!agent?.role) {
      const text = (result.content ?? [])
        .filter(part => part.type === "text")
        .map(part => ("text" in part ? part.text : ""))
        .join("\n");
      return [theme.fg("dim", clipText(text || "done", width))];
    }
    const mark = agent.status === "failed"
      ? theme.fg("error", "✖")
      : agent.status === "running" || agent.status === "starting"
        ? theme.fg("accent", "●")
        : theme.fg("success", "○");
    const lines = [
      `${mark} ${theme.fg("accent", agent.role)}  ${theme.fg("dim", agent.status ?? "")}  ${theme.fg("muted", modelLabel(agent.model))}`,
    ];
    if (agent.error) lines.push(theme.fg("error", agent.error));
    else if (agent.activity) lines.push(theme.fg("dim", clipText(agent.activity, width)));
    if (options.expanded && agent.result) {
      const body = String(agent.result).split("\n");
      const shown = body.length > 12 ? [`… ${body.length - 12} lines hidden`, ...body.slice(-12)] : body;
      lines.push("", ...shown);
    } else if (agent.result) {
      lines.push(theme.fg("dim", "expand for the report"));
    }
    return lines;
  });
}

async function approveWrite(
  ctx: ExtensionContext,
  role: string,
  task: string,
  signal: AbortSignal | undefined,
  model: ModelRef | undefined,
  access: Access,
): Promise<void> {
  if (access === "read") return;
  if (!ctx.hasUI) throw new Error("Shell-capable delegation requires interactive user approval.");
  const approved = await ctx.ui.confirm(
    `Allow ${role} subagent?`,
    `Model: ${modelLabel(model)}\nThe agent can execute commands and change files in ${ctx.cwd}. Sandboxing depends on platform and configuration.\n\nTask: ${clipText(task, 240)}`,
  );
  if (!approved || signal?.aborted) throw new Error("Shell-capable delegation was not approved.");
}

interface RulesRequest {
  instructions?: string;
  issue?: string;
}

export default function (pi: ExtensionAPI): void {
  let ui: ExtensionContext | undefined;

  const refresh = (): void => {
    if (!ui?.hasUI) return;
    const agents = manager.list();
    const lines = formatAgentWidget(agents);
    if (ui.mode === "tui" && lines) ui.ui.setWidget("subagents", (_tui, theme) => widgetView(lines, theme));
    else ui.ui.setWidget("subagents", lines);
    const running = agents.filter(agent => agent.status === "running" || agent.status === "starting");
    const status = running.length === 1
      ? `${running[0].role} · ${modelLabel(running[0].model)}`
      : running.length
        ? `${running.length} agents running`
        : undefined;
    ui.ui.setStatus?.("subagents", status);
  };

  const manager: AgentManager = createAgentManager({
    onUsage: (usage: UsageRecord) => pi.appendUsage(usage),
    onChange: refresh,
    stateDir: stateDirectory(),
  });
  const rawConfig = readPluginConfig().subagents;
  const config = rawConfig && typeof rawConfig === "object" && !Array.isArray(rawConfig) ? (rawConfig as SubagentPluginConfig) : {};
  manager.configure({ sandbox: process.platform === "linux", ...config });

  pi.on("before_agent_start", async event => {
    event.systemPromptOptions.sections.subagents = rules;
  });
  pi.on("session_start", async (_event, ctx) => {
    ui = ctx;
    refresh();
  });
  pi.on("session_shutdown", async () => {
    manager.closeAll({ preserve: true });
    ui?.ui?.setWidget("subagents", undefined);
    ui?.ui?.setStatus?.("subagents", undefined);
    ui = undefined;
  });

  pi.registerCommand("subagents", {
    description: "Open the subagents panel with active agents, history, reports and controls",
    handler: async (_args, ctx) => {
      ui = ctx;
      if (ctx.mode !== "tui") {
        const agents = manager.list();
        if (!agents.length) {
          ctx.ui.notify("No subagents.", "info");
          return;
        }
        ctx.ui.notify(agents.map(formatAgentReport).join("\n\n"), "info");
        return;
      }
      while (true) {
        const action = await ctx.ui.custom<PanelAction | undefined>((tui, theme, keybindings, done) => {
          const panel = new SubagentsPanel({
            tui,
            theme,
            keybindings,
            done,
            getAgents: () => manager.list(),
            stopAgent: id => manager.stop(id),
          });
          const timer = setInterval(() => tui.requestRender(), 250);
          return {
            render: (width: number) => panel.render(width),
            handleInput: (data: string) => panel.handleInput(data),
            handleMouse: event => panel.handleMouse(event),
            invalidate: () => panel.invalidate(),
            dispose: () => clearInterval(timer),
          };
        }, {
          overlay: true,
          overlayOptions: { anchor: "center", width: "96%", maxHeight: "92%", margin: 1 },
        });
        if (!action) break;
        const agent = manager.list().find(item => item.id === action.id);
        if (!agent) continue;
        if (action.type === "forget") {
          const confirmed = await ctx.ui.confirm(`Forget ${agent.role}?`, "This stops the agent and removes it from the subagent list. Its Pi session file is retained.");
          if (confirmed) {
            try {
              manager.close(agent.id);
              ctx.ui.notify(`Forgot ${agent.role}.`, "info");
            } catch (error) {
              ctx.ui.notify((error as Error).message, "error");
            }
          }
          continue;
        }
        const task = await ctx.ui.input(`Continue ${agent.role}`, "Follow-up task for this subagent");
        if (!task?.trim()) continue;
        const model = agent.model ?? manager.resolveModel(agent.role, ctx.model);
        try {
          await approveWrite(ctx, agent.role, task, undefined, model, manager.resolveAccess(agent.role));
          if (agent.status === "starting") {
            ctx.ui.notify("Agent is still starting; wait before sending another task.", "warning");
          } else if (agent.status === "running" || agent.status === "completed") {
            await manager.send(agent.id, task);
            ctx.ui.notify(`Sent follow-up to ${agent.role}.`, "info");
          } else {
            await manager.resume(agent.id, { task, cwd: ctx.cwd, model: ctx.model });
            ctx.ui.notify(`Resumed ${agent.role}.`, "info");
          }
        } catch (error) {
          ctx.ui.notify((error as Error).message, "error");
        }
      }
    },
  });

  pi.registerTool<typeof spawnParameters, AgentSnapshot>({
    name: "spawn_agent",
    label: "Start a Pi subagent",
    description: "Start an independent Pi agent and return its ID. The child uses the current session model unless that role has a model override. Include relevant task context; agents do not receive the conversation. Shell-capable roles require approval.",
    parameters: spawnParameters,
    renderCall: renderCall("spawn"),
    renderResult,
    async execute(_id, params, signal, _update, ctx) {
      ui = ctx;
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const model = manager.resolveModel(params.role, ctx.model);
      await approveWrite(ctx, params.role, params.task, signal, model, manager.resolveAccess(params.role));
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const projectRules: RulesRequest = {};
      pi.events?.emit("rules:request", projectRules);
      if (projectRules.issue) throw new Error(projectRules.issue);
      const info = await manager.start({
        role: params.role,
        task: params.task,
        cwd: ctx.cwd,
        model: ctx.model,
        signal,
        projectInstructions: projectRules.instructions,
      });
      return textResult(formatAgentReport(info), info);
    },
  });

  pi.registerTool<typeof statusParameters, AgentSnapshot | AgentSnapshot[]>({
    name: "agent_status",
    label: "Inspect Pi subagents",
    description: "Inspect one subagent or list all subagents, including the model each one is using.",
    parameters: statusParameters,
    renderCall: renderCall("agents"),
    renderResult,
    async execute(_id, params, _signal, _update, ctx) {
      ui = ctx;
      const info = params.id ? manager.status(params.id) : manager.list();
      const text = Array.isArray(info) ? formatAgentList(info) : formatAgentReport(info);
      return textResult(text, info);
    },
  });

  pi.registerTool<typeof sendParameters, AgentSnapshot>({
    name: "send_agent",
    label: "Send a follow-up to a Pi subagent",
    description: "Steer a running subagent or send a new task to a completed one, preserving its in-memory conversation. The same child model is used. Shell-capable roles require approval.",
    parameters: sendParameters,
    renderCall: renderCall("send"),
    renderResult,
    async execute(_id, params, signal, _update, ctx) {
      ui = ctx;
      const current = manager.status(params.id);
      await approveWrite(ctx, current.role, params.task, signal, current.model, manager.resolveAccess(current.role));
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const info = await manager.send(params.id, params.task);
      return textResult(formatAgentReport(info), info);
    },
  });

  pi.registerTool<typeof resumeParameters, AgentSnapshot>({
    name: "resume_agent",
    label: "Resume a saved Pi subagent",
    description: "Reopen a persisted subagent session with a new task after the parent or child closed. Uses the current session model unless that role has an override. Shell-capable roles require approval.",
    parameters: resumeParameters,
    renderCall: renderCall("resume"),
    renderResult,
    async execute(_id, params, signal, _update, ctx) {
      ui = ctx;
      const current = manager.status(params.id);
      const model = manager.resolveModel(current.role, ctx.model);
      await approveWrite(ctx, current.role, params.task, signal, model, manager.resolveAccess(current.role));
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const info = await manager.resume(params.id, { task: params.task, cwd: ctx.cwd, model: ctx.model, signal });
      return textResult(formatAgentReport(info), info);
    },
  });

  pi.registerTool<typeof waitParameters, AgentSnapshot>({
    name: "wait_agent",
    label: "Wait for a Pi subagent",
    description: "Wait up to 60 seconds for one agent, then return its status, model, and final report if completed.",
    parameters: waitParameters,
    renderCall: renderCall("wait"),
    renderResult,
    async execute(_id, params, signal, onUpdate, ctx) {
      ui = ctx;
      const seconds = params.seconds ?? 30;
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 60) throw new Error("Invalid wait duration.");
      const deadline = Date.now() + seconds * 1000;
      let info = manager.status(params.id);
      let last = "";
      while (info.status === "running" && Date.now() < deadline) {
        if (signal?.aborted) throw new Error("Wait cancelled; the agent continues running.");
        const text = formatAgentReport(info);
        if (text !== last) {
          last = text;
          onUpdate?.({ content: [{ type: "text", text }], details: info });
        }
        await new Promise(resolve => setTimeout(resolve, 200));
        info = manager.status(params.id);
      }
      return textResult(formatAgentReport(info), info);
    },
  });

  pi.registerTool<typeof closeParameters, undefined>({
    name: "close_agent",
    label: "Close a Pi subagent",
    description: "Stop and forget a subagent, including a running one. Its Pi session file is retained.",
    parameters: closeParameters,
    renderCall: renderCall("close"),
    renderResult,
    async execute(_id, params, _signal, _update, ctx) {
      ui = ctx;
      manager.close(params.id);
      return textResult("Agent closed.", undefined);
    },
  });
}
