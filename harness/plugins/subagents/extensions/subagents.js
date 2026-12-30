import { readFileSync } from "node:fs";
import { clipLine, clipText, formatAgentLine, formatAgentList, formatAgentReport, formatAgentWidget, modelLabel, toolView, widgetView } from "./display.js";
import { createAgentManager, MAX_TASK, pluginConfigPath, readPluginConfig, roles, stateDirectory } from "./manager.js";

const rules = readFileSync(new URL("../rules.md", import.meta.url), "utf8");

export { clipText, createAgentManager, formatAgentLine, formatAgentReport, formatAgentWidget, modelLabel, pluginConfigPath, readPluginConfig, stateDirectory };

const textResult = (text, details = {}) => ({ content: [{ type: "text", text }], details });
const textField = { type: "string", minLength: 1, maxLength: MAX_TASK };
const idField = { type: "string", minLength: 1, maxLength: 64 };
const schema = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });

function renderCall(label) {
  return (args, theme) => toolView(width => {
    const role = args.role ? theme.fg("accent", args.role) : "";
    const task = args.task ? theme.fg("dim", clipText(args.task, Math.max(12, width - label.length - (args.role?.length ?? 0) - 4))) : "";
    return [[theme.fg("toolTitle", label), role, task].filter(Boolean).join(" ")];
  });
}

function renderResult(result, { expanded }, theme) {
  const details = result?.details;
  return toolView(width => {
    if (Array.isArray(details)) {
      if (!details.length) return [theme.fg("dim", "No subagents.")];
      return details.slice(0, expanded ? details.length : 6).map(agent => theme.fg("dim", formatAgentLine(agent, width)));
    }
    if (!details?.role) {
      const text = (result?.content ?? []).filter(part => part.type === "text").map(part => part.text).join("\n");
      return [theme.fg("dim", clipText(text || "done", width))];
    }
    const mark = details.status === "failed" ? theme.fg("error", "✖") : details.status === "running" || details.status === "starting" ? theme.fg("accent", "●") : theme.fg("success", "○");
    const lines = [`${mark} ${theme.fg("accent", details.role)}  ${theme.fg("dim", details.status)}  ${theme.fg("muted", modelLabel(details.model))}`];
    if (details.error) lines.push(theme.fg("error", details.error));
    else if (details.activity) lines.push(theme.fg("dim", clipText(details.activity, width)));
    if (expanded && details.result) {
      const body = String(details.result).split("\n");
      const shown = body.length > 12 ? [`… ${body.length - 12} lines hidden`, ...body.slice(-12)] : body;
      lines.push("", ...shown);
    } else if (details.result) lines.push(theme.fg("dim", "expand for the report"));
    return lines;
  });
}

async function approveWrite(ctx, role, task, signal, model) {
  if (!["implementer", "developer", "tester", "researcher"].includes(role)) return;
  if (!ctx.hasUI) throw new Error("Shell-capable delegation requires interactive user approval.");
  const approved = await ctx.ui.confirm(
    `Allow ${role} subagent?`,
    `Model: ${modelLabel(model)}\nThe agent can execute commands and change files in ${ctx.cwd}. It is not sandboxed.\n\nTask: ${clipText(task, 240)}`,
  );
  if (!approved || signal?.aborted) throw new Error("Shell-capable delegation was not approved.");
}

export default function (pi) {
  let ui;
  const refresh = () => {
    if (!ui?.hasUI) return;
    const lines = formatAgentWidget(manager.list(), manager.slots());
    if (ui.mode === "tui" && lines) ui.ui.setWidget("subagents", (_tui, theme) => widgetView(lines, theme));
    else ui.ui.setWidget("subagents", lines);
    const running = manager.list().filter(agent => agent.status === "running" || agent.status === "starting");
    const status = running.length === 1 ? `${running[0].role} · ${modelLabel(running[0].model)}` : running.length ? `${running.length} agents running` : undefined;
    ui.ui.setStatus?.("subagents", status);
  };
  const manager = createAgentManager({ onUsage: usage => pi.appendUsage(usage), onChange: refresh, stateDir: stateDirectory() });
  manager.configure({ sandbox: process.platform === "linux", ...(readPluginConfig().subagents ?? {}) });
  pi.on("before_agent_start", async event => { event.systemPromptOptions.sections.subagents = rules; });
  pi.on("session_start", async (_event, ctx) => { ui = ctx; refresh(); });
  pi.on("session_shutdown", async () => { manager.closeAll({ preserve: true }); ui?.ui?.setWidget("subagents", undefined); ui?.ui?.setStatus?.("subagents", undefined); ui = undefined; });
  pi.registerCommand("subagents", {
    description: "Show active subagents, the model each one is using, and what it is doing",
    handler: async (_args, ctx) => {
      ui = ctx;
      const agents = manager.list();
      if (!agents.length) { ctx.ui.notify("No subagents.", "info"); return; }
      if (ctx.mode !== "tui") { ctx.ui.notify(agents.map(formatAgentReport).join("\n\n"), "info"); return; }
      const labels = agents.map(agent => `${agent.id.slice(0, 8)}  ${formatAgentLine(agent)}`);
      const choice = await ctx.ui.select("Subagents", labels);
      const agent = agents.find(item => choice?.startsWith(item.id.slice(0, 8)));
      if (!agent) return;
      await ctx.ui.custom((tui, theme, keybindings, done) => {
        let timer;
        const stop = () => { clearInterval(timer); done(); };
        timer = setInterval(() => tui.requestRender(), 250);
        return {
          render(width) {
            const current = manager.list().find(item => item.id === agent.id) ?? agent;
            const lines = [
              theme.fg("accent", `${current.role} · ${current.status}`),
              theme.fg("muted", modelLabel(current.model)),
              theme.fg("dim", current.id),
              "",
              ...(current.steps.length ? current.steps : ["No activity yet."]),
            ];
            if (current.result) {
              const body = String(current.result).split("\n");
              lines.push("", ...(body.length > 16 ? [`… ${body.length - 16} lines hidden`, ...body.slice(-16)] : body));
            }
            if (current.error) lines.push("", current.error);
            lines.push("", theme.fg("dim", "escape closes"));
            return lines.flatMap(line => String(line).split("\n")).map(line => clipLine(line, width));
          },
          handleInput(data) {
            if (keybindings.matches(data, "tui.select.cancel")) stop();
          },
          invalidate() {},
          dispose() { clearInterval(timer); },
        };
      });
    },
  });
  pi.registerTool({
    name: "spawn_agent", label: "Start a Pi subagent",
    description: "Start an independent Pi agent and return its ID. The child uses the current session model unless that role has a model override. Include relevant task context; agents do not receive the conversation. Shell-capable roles require approval.",
    parameters: schema({ role: { type: "string", enum: Object.keys(roles) }, task: textField }, ["role", "task"]),
    renderCall: renderCall("spawn"),
    renderResult,
    async execute(_id, params, signal, _update, ctx) {
      ui = ctx;
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const model = manager.resolveModel(params.role, ctx.model);
      await approveWrite(ctx, params.role, params.task, signal, model);
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const projectRules = {};
      pi.events?.emit("rules:request", projectRules);
      if (projectRules.issue) throw new Error(projectRules.issue);
      const info = await manager.start({ ...params, cwd: ctx.cwd, model: ctx.model, signal, projectInstructions: projectRules.instructions });
      return textResult(formatAgentReport(info), info);
    },
  });
  pi.registerTool({
    name: "agent_status", label: "Inspect Pi subagents",
    description: "Inspect one subagent or list all subagents, including the model each one is using.",
    parameters: schema({ id: idField }, []),
    renderCall: renderCall("agents"),
    renderResult,
    async execute(_id, params, _signal, _update, ctx) {
      ui = ctx;
      const info = params.id ? manager.status(params.id) : manager.list();
      const text = Array.isArray(info) ? formatAgentList(info) : formatAgentReport(info);
      return textResult(text, info);
    },
  });
  pi.registerTool({
    name: "send_agent", label: "Send a follow-up to a Pi subagent",
    description: "Steer a running subagent or send a new task to a completed one, preserving its in-memory conversation. The same child model is used. Shell-capable roles require approval.",
    parameters: schema({ id: idField, task: textField }, ["id", "task"]),
    renderCall: renderCall("send"),
    renderResult,
    async execute(_id, params, signal, _update, ctx) {
      ui = ctx;
      const current = manager.status(params.id);
      await approveWrite(ctx, current.role, params.task, signal, current.model);
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const info = await manager.send(params.id, params.task);
      return textResult(formatAgentReport(info), info);
    },
  });
  pi.registerTool({
    name: "resume_agent", label: "Resume a saved Pi subagent",
    description: "Reopen a persisted subagent session with a new task after the parent or child closed. Uses the current session model unless that role has an override. Shell-capable roles require approval.",
    parameters: schema({ id: idField, task: textField }, ["id", "task"]),
    renderCall: renderCall("resume"),
    renderResult,
    async execute(_id, params, signal, _update, ctx) {
      ui = ctx;
      const current = manager.status(params.id);
      const model = manager.resolveModel(current.role, ctx.model);
      await approveWrite(ctx, current.role, params.task, signal, model);
      if (signal?.aborted) throw new Error("Delegation cancelled.");
      const info = await manager.resume(params.id, { task: params.task, cwd: ctx.cwd, model: ctx.model, signal });
      return textResult(formatAgentReport(info), info);
    },
  });
  pi.registerTool({
    name: "wait_agent", label: "Wait for a Pi subagent",
    description: "Wait up to 60 seconds for one agent, then return its status, model, and final report if completed.",
    parameters: schema({ id: idField, seconds: { type: "integer", minimum: 1, maximum: 60 } }, ["id"]),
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
  pi.registerTool({
    name: "close_agent", label: "Close a Pi subagent",
    description: "Stop and remove a subagent, including a running one.",
    parameters: schema({ id: idField }, ["id"]),
    renderCall: renderCall("close"),
    renderResult,
    async execute(_id, params, _signal, _update, ctx) { ui = ctx; manager.close(params.id); return textResult("Agent closed."); },
  });
}
