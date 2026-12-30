import type { Theme } from "@earendil-works/pi-coding-agent";
import {
  matchesKey,
  truncateToWidth,
  wrapTextWithAnsi,
  type KeybindingsManager,
  type TUI,
  type TuiMouseEvent,
  type TuiMouseEventResult,
} from "@earendil-works/pi-tui";
import { modelLabel, statusMark } from "./display.ts";
import type { AgentView } from "./types.ts";

export type PanelAction = { type: "reuse" | "forget"; id: string };

export interface SubagentsPanelOptions {
  tui: TUI;
  theme: Theme;
  keybindings: Pick<KeybindingsManager, "matches">;
  done: (result: PanelAction | undefined) => void;
  getAgents: () => AgentView[];
  stopAgent?: (id: string) => void;
}

interface ListRow {
  kind: "header" | "agent";
  text: string;
  agentId?: string;
}

function isActive(status: string): boolean {
  return status === "starting" || status === "running";
}

function isFinished(status: string): boolean {
  return status === "completed" || status === "failed";
}

function isHistory(status: string): boolean {
  return status === "disconnected" || status === "closed";
}

function statusColor(status: string): "accent" | "success" | "error" | "dim" {
  if (isActive(status)) return "accent";
  if (status === "completed") return "success";
  if (status === "failed") return "error";
  return "dim";
}

export class SubagentsPanel {
  private readonly tui: TUI;
  private readonly theme: Theme;
  private readonly keybindings: Pick<KeybindingsManager, "matches">;
  private readonly done: (result: PanelAction | undefined) => void;
  private readonly getAgents: () => AgentView[];
  private readonly stopAgent?: (id: string) => void;

  private view: "list" | "detail" = "list";
  private selectedId: string | undefined;
  private listScrollTop = 0;
  private detailScroll = 0;
  private detailMaxScroll = 0;
  private followDetail = true;

  constructor(options: SubagentsPanelOptions) {
    this.tui = options.tui;
    this.theme = options.theme;
    this.keybindings = options.keybindings;
    this.done = options.done;
    this.getAgents = options.getAgents;
    this.stopAgent = options.stopAgent;
  }

  private panelHeight(): number {
    const rows = this.tui.terminal?.rows ?? 24;
    return Math.max(6, Math.min(rows - 2, Math.floor(rows * 0.92)));
  }

  private bodyHeight(): number {
    return Math.max(1, this.panelHeight() - 4);
  }

  private orderedAgents(agents: AgentView[]): AgentView[] {
    const active = agents.filter(agent => isActive(agent.status));
    const finished = agents.filter(agent => isFinished(agent.status));
    const history = agents.filter(agent => isHistory(agent.status) || (!isActive(agent.status) && !isFinished(agent.status)));
    return [...active, ...finished, ...history];
  }

  private ensureSelected(ordered: AgentView[]): AgentView | undefined {
    const current = ordered.find(agent => agent.id === this.selectedId);
    if (current) return current;
    this.selectedId = ordered[0]?.id;
    this.detailScroll = 0;
    return ordered[0];
  }

  private selectedAgent(agents: AgentView[]): AgentView | undefined {
    return this.ensureSelected(this.orderedAgents(agents));
  }

  private moveSelection(agents: AgentView[], delta: number): void {
    const ordered = this.orderedAgents(agents);
    if (!ordered.length) return;
    const selected = this.ensureSelected(ordered);
    const index = Math.max(0, ordered.findIndex(agent => agent.id === selected?.id));
    const next = ordered[Math.max(0, Math.min(ordered.length - 1, index + delta))];
    if (next && next.id !== this.selectedId) {
      this.selectedId = next.id;
      this.detailScroll = 0;
    }
  }

  private buildListRows(agents: AgentView[], selectedId: string | undefined): ListRow[] {
    const sections: Array<{ title: string; items: AgentView[] }> = [
      { title: "Active", items: agents.filter(agent => isActive(agent.status)) },
      { title: "Finished", items: agents.filter(agent => isFinished(agent.status)) },
      {
        title: "History",
        items: agents.filter(agent => isHistory(agent.status) || (!isActive(agent.status) && !isFinished(agent.status))),
      },
    ];
    const rows: ListRow[] = [];
    for (const section of sections) {
      if (!section.items.length) continue;
      rows.push({ kind: "header", text: `── ${section.title} (${section.items.length}) ──` });
      for (const agent of section.items) {
        const selected = agent.id === selectedId;
        const prefix = selected ? "▶ " : "  ";
        const mark = statusMark(agent.status);
        const tail = agent.task ? agent.task.replace(/\s+/g, " ").trim() : agent.activity ?? "";
        const line = [
          `${prefix}${mark} ${agent.role}`,
          agent.status,
          modelLabel(agent.model),
          tail,
        ].filter(Boolean).join("  ");
        rows.push({
          kind: "agent",
          text: selected ? this.theme.fg("accent", line) : line,
          agentId: agent.id,
        });
      }
    }
    if (!rows.length) rows.push({ kind: "header", text: "No subagents yet." });
    return rows;
  }

  private wrapLines(lines: string[], width: number): string[] {
    const wrapped: string[] = [];
    for (const line of lines) {
      if (!line) {
        wrapped.push("");
        continue;
      }
      const parts = wrapTextWithAnsi(line, width);
      if (parts.length) wrapped.push(...parts);
      else wrapped.push("");
    }
    return wrapped;
  }

  private detailLines(agent: AgentView, innerWidth: number): string[] {
    const raw: string[] = [];
    const model = modelLabel(agent.model);
    raw.push(this.theme.fg("dim", `id ${agent.id}${agent.createdAt ? ` · created ${agent.createdAt}` : ""} · model ${model}`));
    if (agent.task) {
      raw.push(this.theme.fg("accent", "Task"));
      raw.push(...String(agent.task).split("\n"));
    }
    if (agent.activity) raw.push(`${this.theme.fg("dim", "Activity")}  ${agent.activity}`);
    if (agent.error) raw.push(this.theme.fg("error", `Error: ${agent.error}`));
    raw.push("");
    const steps = agent.steps ?? [];
    if (steps.length) {
      raw.push(this.theme.fg("accent", `Steps (${steps.length})`));
      raw.push(...steps);
      raw.push("");
    }
    if (agent.result) {
      const body = String(agent.result).split("\n");
      raw.push(this.theme.fg("accent", `${isActive(agent.status) ? "Live output" : "Report"} (${body.length} lines)`));
      raw.push(...body);
    } else if (isActive(agent.status)) {
      raw.push(this.theme.fg("dim", "Running; no report yet."));
    } else {
      raw.push(this.theme.fg("dim", "No report."));
    }
    return this.wrapLines(raw, innerWidth);
  }

  private listView(width: number): { summary: string; body: string[]; footer: string } {
    const innerWidth = Math.max(1, width - 2);
    const bodyHeight = this.bodyHeight();
    const agents = this.getAgents();
    const ordered = this.orderedAgents(agents);
    const selected = this.ensureSelected(ordered);
    const active = ordered.filter(agent => isActive(agent.status)).length;
    const finished = ordered.filter(agent => isFinished(agent.status)).length;
    const saved = ordered.filter(agent => isHistory(agent.status) || (!isActive(agent.status) && !isFinished(agent.status))).length;
    const parts = [`${active} active`, `${finished} finished`];
    if (saved) parts.push(`${saved} saved`);
    const summary = `${this.theme.fg("accent", "Subagents")} ${this.theme.fg("dim", `· ${parts.join(" · ")}`)}`;
    const rows = this.buildListRows(agents, selected?.id);
    const selectedRow = selected ? rows.findIndex(row => row.agentId === selected.id) : -1;
    const maxScroll = Math.max(0, rows.length - bodyHeight);
    if (selectedRow >= 0) {
      if (selectedRow < this.listScrollTop) this.listScrollTop = selectedRow;
      else if (selectedRow >= this.listScrollTop + bodyHeight) this.listScrollTop = selectedRow - bodyHeight + 1;
    }
    this.listScrollTop = Math.max(0, Math.min(maxScroll, this.listScrollTop));
    const visible = rows.slice(this.listScrollTop, this.listScrollTop + bodyHeight).map(row => row.text);
    while (visible.length < bodyHeight) visible.push("");
    const footer = this.theme.fg("dim", "↑↓ PgUp/PgDn · Enter open · s stop · r reuse · d forget · Esc close");
    return { summary, body: visible, footer };
  }

  private detailView(width: number): { summary: string; body: string[]; footer: string } | undefined {
    const innerWidth = Math.max(1, width - 2);
    const bodyHeight = this.bodyHeight();
    const agents = this.getAgents();
    const selected = this.selectedAgent(agents);
    if (!selected) {
      this.view = "list";
      return undefined;
    }
    const mark = this.theme.fg(statusColor(selected.status), statusMark(selected.status));
    const summary = `${mark} ${this.theme.fg("accent", selected.role)}  ${this.theme.fg(statusColor(selected.status), selected.status)}  ${this.theme.fg("muted", modelLabel(selected.model))}`;
    const lines = this.detailLines(selected, innerWidth);
    this.detailMaxScroll = Math.max(0, lines.length - bodyHeight);
    this.detailScroll = this.followDetail && isActive(selected.status)
      ? this.detailMaxScroll
      : Math.max(0, Math.min(this.detailMaxScroll, this.detailScroll));
    const visible = lines.slice(this.detailScroll, this.detailScroll + bodyHeight);
    while (visible.length < bodyHeight) visible.push("");
    const hints = "↑↓ PgUp/PgDn scroll · End latest · s stop · r reuse · d forget · Esc back";
    const footer = lines.length > bodyHeight
      ? `${this.detailScroll + 1}-${Math.min(lines.length, this.detailScroll + bodyHeight)}/${lines.length} · ${hints}`
      : hints;
    return { summary, body: visible, footer: this.theme.fg("dim", footer) };
  }

  private boxRow(content: string, innerWidth: number): string {
    return `${this.theme.fg("border", "│")}${truncateToWidth(content, innerWidth, "…", true)}${this.theme.fg("border", "│")}`;
  }

  render(width: number): string[] {
    const innerWidth = Math.max(1, width - 2);
    let view = this.view === "detail" ? this.detailView(width) : undefined;
    if (!view) view = this.listView(width);
    return [
      this.theme.fg("border", `╭${"─".repeat(innerWidth)}╮`),
      this.boxRow(view.summary, innerWidth),
      ...view.body.map(line => this.boxRow(line, innerWidth)),
      this.boxRow(view.footer, innerWidth),
      this.theme.fg("border", `╰${"─".repeat(innerWidth)}╯`),
    ];
  }

  handleInput(data: string): void {
    const agents = this.getAgents();
    if (this.view === "detail") {
      if (this.keybindings.matches(data, "tui.select.cancel") || matchesKey(data, "backspace")) {
        this.view = "list";
        this.detailScroll = 0;
        this.tui.requestRender();
        return;
      }
      if (this.keybindings.matches(data, "tui.select.up") || matchesKey(data, "k")) {
        this.followDetail = false;
        this.detailScroll = Math.max(0, this.detailScroll - 1);
      } else if (this.keybindings.matches(data, "tui.select.down") || matchesKey(data, "j")) {
        this.followDetail = false;
        this.detailScroll = Math.min(this.detailMaxScroll, this.detailScroll + 1);
      } else if (this.keybindings.matches(data, "tui.select.pageUp")) {
        this.followDetail = false;
        this.detailScroll = Math.max(0, this.detailScroll - Math.max(1, this.bodyHeight() - 1));
      } else if (this.keybindings.matches(data, "tui.select.pageDown")) {
        this.followDetail = false;
        this.detailScroll = Math.min(this.detailMaxScroll, this.detailScroll + Math.max(1, this.bodyHeight() - 1));
      } else if (matchesKey(data, "home")) {
        this.followDetail = false;
        this.detailScroll = 0;
      } else if (matchesKey(data, "end")) {
        this.followDetail = true;
        this.detailScroll = this.detailMaxScroll;
      } else if (matchesKey(data, "s")) {
        const selected = this.selectedAgent(agents);
        if (selected && !isHistory(selected.status)) this.stopAgent?.(selected.id);
      } else if (matchesKey(data, "r") || matchesKey(data, "d")) {
        const selected = this.selectedAgent(agents);
        if (selected) {
          this.done({ type: matchesKey(data, "d") ? "forget" : "reuse", id: selected.id });
          return;
        }
      }
      this.tui.requestRender();
      return;
    }

    const ordered = this.orderedAgents(agents);
    if (this.keybindings.matches(data, "tui.select.cancel")) {
      this.done(undefined);
      return;
    }
    if (!ordered.length) return;
    const selected = this.ensureSelected(ordered);
    if (this.keybindings.matches(data, "tui.select.up") || matchesKey(data, "k")) {
      this.moveSelection(agents, -1);
    } else if (this.keybindings.matches(data, "tui.select.down") || matchesKey(data, "j")) {
      this.moveSelection(agents, 1);
    } else if (this.keybindings.matches(data, "tui.select.pageUp")) {
      this.moveSelection(agents, -Math.max(1, this.bodyHeight() - 2));
    } else if (this.keybindings.matches(data, "tui.select.pageDown")) {
      this.moveSelection(agents, Math.max(1, this.bodyHeight() - 2));
    } else if (this.keybindings.matches(data, "tui.select.confirm")) {
      this.view = "detail";
      this.detailScroll = 0;
      this.followDetail = true;
    } else if (matchesKey(data, "r") || matchesKey(data, "d")) {
      if (selected) {
        this.done({ type: matchesKey(data, "d") ? "forget" : "reuse", id: selected.id });
        return;
      }
    } else if (matchesKey(data, "s")) {
      if (selected && !isHistory(selected.status)) this.stopAgent?.(selected.id);
    } else {
      return;
    }
    this.tui.requestRender();
  }

  handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
    if (event.type !== "wheel") return undefined;
    const delta = event.wheelDelta ?? 0;
    if (!delta) return undefined;
    if (this.view === "detail") {
      this.followDetail = false;
      this.detailScroll = Math.max(0, Math.min(this.detailMaxScroll, this.detailScroll + delta));
    } else {
      this.moveSelection(this.getAgents(), Math.sign(delta));
    }
    this.tui.requestRender();
    return { handled: true };
  }

  invalidate(): void {}
}
