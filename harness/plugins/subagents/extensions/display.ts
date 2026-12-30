import type { Theme } from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import type { AgentView, ModelRef } from "./types.ts";

export interface ToolResultLike {
  content?: Array<{ type?: string; text?: string }>;
}

export function clipText(text: unknown, max = 72): string {
  const line = String(text ?? "").replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, Math.max(0, max - 1))}…` : line;
}

export function clipLine(line: string, width: number): string {
  const plain = String(line).replace(/\u001b\[[0-9;]*m/g, "");
  return plain.length <= width ? line : `${plain.slice(0, Math.max(0, width - 1))}…`;
}

export function modelLabel(model: ModelRef | undefined): string {
  if (!model?.id) return "unknown model";
  return model.provider ? `${model.provider}/${model.id}` : model.id;
}

export function toolLabel(name: string, args: Record<string, unknown> = {}): string {
  const raw = args.command ?? args.path ?? args.pattern ?? args.file ?? args.query;
  const detail = typeof raw === "string" ? raw : "";
  return clipText(detail ? `${name} ${detail}` : name);
}

export function resultLabel(result: ToolResultLike | undefined, isError = false): string {
  const text = (result?.content ?? []).filter(part => part.type === "text").map(part => part.text ?? "").join(" ");
  const line = clipText(text || (isError ? "error" : "done"));
  return isError ? `error ${line}` : line;
}

export function currentStep(agent: AgentView): string {
  const steps = (agent.steps ?? []).filter(step => step && step !== "starting");
  return steps.at(-1) || agent.activity || agent.error || "";
}

export function formatAgentLine(agent: AgentView, width = 72): string {
  const mark = agent.status === "running" || agent.status === "starting" ? "●" : agent.status === "failed" ? "✖" : "○";
  const head = `${mark} ${agent.role}  ${agent.status}  ${modelLabel(agent.model)}`;
  const step = String(currentStep(agent)).replace(/^\s+/, "").replace(/^→\s*/, "");
  if (!step) return clipText(head, width);
  const room = width - head.length - 2;
  if (room < 8) return clipText(head, width);
  return `${head}  ${clipText(step, room)}`;
}

export function formatAgentWidget(agents: AgentView[], slots: { limit?: number } = {}): string[] | undefined {
  const live = agents.filter(agent => agent.status !== "disconnected");
  if (!live.length) return undefined;
  const limit = Number.isInteger(slots.limit) ? (slots.limit as number) : live.length;
  const running = live.filter(agent => agent.status === "running" || agent.status === "starting").length;
  const lines = [`subagents ${live.length}/${limit}${running ? ` · ${running} running` : ""}`];
  for (const agent of live.slice(0, 4)) lines.push(formatAgentLine(agent));
  if (live.length > 4) lines.push(`+${live.length - 4} more · /subagents`);
  return lines;
}

export function formatAgentReport(agent: AgentView): string {
  const lines = [`${agent.role} · ${agent.status}`, `id ${agent.id}`, `model ${modelLabel(agent.model)}`];
  if (agent.activity) lines.push(agent.activity);
  if (agent.error) lines.push(agent.error);
  if (agent.result) lines.push("", agent.result);
  return lines.join("\n");
}

export function formatAgentList(agents: AgentView[]): string {
  if (!agents.length) return "No subagents.";
  return agents.map(agent => `${agent.id}  ${agent.role}  ${agent.status}  ${modelLabel(agent.model)}`).join("\n");
}

function paint(line: string, theme: Theme): string {
  if (line.startsWith("✖")) return theme.fg("error", line);
  if (line.startsWith("●") || line.startsWith("subagents ")) return theme.fg("accent", line);
  return theme.fg("dim", line);
}

export function widgetView(lines: string[], theme: Theme): Component {
  return {
    render(width) {
      return lines.map(line => paint(clipLine(line, width), theme));
    },
    invalidate() {},
  };
}

export function toolView(build: (width: number) => string[]): Component {
  return {
    render(width) {
      return build(width).map(line => clipLine(line, width));
    },
    invalidate() {},
  };
}
