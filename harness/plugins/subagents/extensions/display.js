export function clipText(text, max = 72) {
  const line = String(text ?? "").replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, Math.max(0, max - 1))}…` : line;
}

export function clipLine(line, width) {
  const plain = String(line).replace(/\u001b\[[0-9;]*m/g, "");
  return plain.length <= width ? line : `${plain.slice(0, Math.max(0, width - 1))}…`;
}

export function modelLabel(model) {
  if (!model?.id) return "unknown model";
  return model.provider ? `${model.provider}/${model.id}` : model.id;
}

export function toolLabel(name, args = {}) {
  const detail = args.command ?? args.path ?? args.pattern ?? args.file ?? args.query ?? "";
  return clipText(detail ? `${name} ${detail}` : name);
}

export function resultLabel(result, isError) {
  const text = (result?.content ?? []).filter(part => part.type === "text").map(part => part.text).join(" ");
  const line = clipText(text || (isError ? "error" : "done"));
  return isError ? `error ${line}` : line;
}

export function currentStep(agent) {
  const steps = (agent.steps ?? []).filter(step => step && step !== "starting");
  return steps.at(-1) || agent.activity || agent.error || "";
}

export function formatAgentLine(agent, width = 72) {
  const mark = agent.status === "running" || agent.status === "starting" ? "●" : agent.status === "failed" ? "✖" : "○";
  const head = `${mark} ${agent.role}  ${agent.status}  ${modelLabel(agent.model)}`;
  const step = String(currentStep(agent)).replace(/^\s+/, "").replace(/^→\s*/, "");
  if (!step) return clipText(head, width);
  const room = width - head.length - 2;
  if (room < 8) return clipText(head, width);
  return `${head}  ${clipText(step, room)}`;
}

export function formatAgentWidget(agents, slots = {}) {
  const live = agents.filter(agent => agent.status !== "disconnected");
  if (!live.length) return undefined;
  const limit = Number.isInteger(slots.limit) ? slots.limit : live.length;
  const running = live.filter(agent => agent.status === "running" || agent.status === "starting").length;
  const lines = [`agents ${live.length}/${limit}${running ? ` · ${running} running` : ""}`];
  for (const agent of live.slice(0, 4)) lines.push(formatAgentLine(agent));
  if (live.length > 4) lines.push(`+${live.length - 4} more · /subagents`);
  return lines;
}

export function formatAgentReport(agent) {
  const lines = [`${agent.role} · ${agent.status}`, `id ${agent.id}`, `model ${modelLabel(agent.model)}`];
  if (agent.activity) lines.push(agent.activity);
  if (agent.error) lines.push(agent.error);
  if (agent.result) lines.push("", agent.result);
  return lines.join("\n");
}

export function formatAgentList(agents) {
  if (!agents.length) return "No subagents.";
  return agents.map(agent => `${agent.id}  ${agent.role}  ${agent.status}  ${modelLabel(agent.model)}`).join("\n");
}

function paint(line, theme) {
  if (line.startsWith("✖")) return theme.fg("error", line);
  if (line.startsWith("●") || line.startsWith("agents ")) return theme.fg("accent", line);
  return theme.fg("dim", line);
}

export function widgetView(lines, theme) {
  return {
    render(width) {
      return lines.map(line => paint(clipLine(line, width), theme));
    },
    invalidate() {},
  };
}

export function toolView(build) {
  return {
    render(width) {
      return build(width).map(line => clipLine(line, width));
    },
    invalidate() {},
  };
}
