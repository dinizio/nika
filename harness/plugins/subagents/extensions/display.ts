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

export function statusMark(status: string): string {
  if (status === "running" || status === "starting") return "●";
  if (status === "completed") return "✓";
  if (status === "failed") return "✖";
  return "○";
}

export function formatAgentLine(agent: AgentView, width = 72): string {
  const mark = statusMark(agent.status);
  const head = `${mark} ${agent.role}  ${agent.status}  ${modelLabel(agent.model)}`;
  const step = String(currentStep(agent)).replace(/^\s+/, "").replace(/^→\s*/, "");
  if (!step) return clipText(head, width);
  const room = width - head.length - 2;
  if (room < 8) return clipText(head, width);
  return `${head}  ${clipText(step, room)}`;
}

export function formatAgentWidget(agents: AgentView[]): string[] | undefined {
  const live = agents.filter(agent => agent.status !== "disconnected" && agent.status !== "closed");
  if (!live.length) return undefined;
  const running = live.filter(agent => agent.status === "running" || agent.status === "starting").length;
  const completed = live.filter(agent => agent.status === "completed").length;
  const failed = live.filter(agent => agent.status === "failed").length;
  const saved = agents.filter(agent => agent.status === "disconnected" || agent.status === "closed").length;
  const parts: string[] = [];
  if (running) parts.push(`${running} running`);
  if (completed) parts.push(`${completed} completed`);
  if (failed) parts.push(`${failed} failed`);
  if (saved) parts.push(`${saved} saved`);
  const lines = [`subagents ${parts.join(" · ")}`];
  for (const agent of live) lines.push(formatAgentLine(agent));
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
  if (line.startsWith("✓")) return theme.fg("success", line);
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
