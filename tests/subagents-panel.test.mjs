import test from "node:test";
import assert from "node:assert/strict";
import { visibleWidth } from "@earendil-works/pi-tui";
import { SubagentsPanel } from "../harness/plugins/subagents/extensions/subagents.ts";

const bindingKeys = {
  "tui.select.up": ["up"],
  "tui.select.down": ["down"],
  "tui.select.pageUp": ["pageUp"],
  "tui.select.pageDown": ["pageDown"],
  "tui.select.confirm": ["enter", "return"],
  "tui.select.cancel": ["escape", "ctrl+c"],
};

function fakeKeybindings() {
  return { matches: (data, action) => (bindingKeys[action] ?? []).includes(data) };
}

function fakeTui(rows = 24) {
  return {
    terminal: { rows },
    renders: 0,
    requestRender() { this.renders += 1; },
  };
}

const theme = { fg: (_color, text) => text };

function makePanel(agents, options = {}) {
  const tui = options.tui ?? fakeTui();
  const stopped = [];
  const actions = [];
  const panel = new SubagentsPanel({
    tui,
    theme,
    keybindings: fakeKeybindings(),
    done: action => actions.push(action),
    getAgents: () => agents,
    stopAgent: id => stopped.push(id),
  });
  return { panel, tui, stopped, actions };
}

function plain(lines) {
  return lines.map(line => line.replace(/[│╭╮─╰╯]/g, "")).join("\n");
}

test("panel groups active, finished and saved agents without a fixed slot limit", () => {
  const agents = [
    { id: "a1", role: "reviewer", status: "running", model: { provider: "openai-codex", id: "gpt-6-luna" }, task: "Review auth" },
    { id: "a2", role: "explorer", status: "running", model: { provider: "mock", id: "mock" }, task: "Find login" },
    { id: "a3", role: "analyst", status: "completed", model: { provider: "mock", id: "mock" }, task: "Analyze" },
    { id: "a4", role: "planner", status: "failed", model: { provider: "mock", id: "mock" }, task: "Plan" },
    { id: "a5", role: "designer", status: "disconnected", model: { provider: "mock", id: "mock" }, task: "Old saved work" },
  ];
  const { panel } = makePanel(agents);
  const lines = panel.render(80);
  assert.equal(lines.length, 22);
  assert.ok(lines.every(line => visibleWidth(line) === 80));
  const text = plain(lines);
  assert.match(text, /Subagents · 2 active · 2 finished · 1 saved/);
  assert.match(text, /Active \(2\)/);
  assert.match(text, /Finished \(2\)/);
  assert.match(text, /History \(1\)/);
  assert.match(text, /Review auth/);
  assert.match(text, /Old saved work/);
  assert.equal(/\/4\b|4\/4|limit/i.test(text), false);
});

test("panel detail shows the complete report and scrolls through it", () => {
  const report = Array.from({ length: 80 }, (_, index) => `line-${String(index + 1).padStart(3, "0")}`).join("\n");
  const agents = [{ id: "a1", role: "reviewer", status: "completed", model: { provider: "mock", id: "mock" }, task: "Review long", result: report }];
  const { panel, tui } = makePanel(agents);
  panel.render(80);
  panel.handleInput("enter");
  let text = plain(panel.render(80));
  assert.match(text, /Report \(80 lines\)/);
  assert.match(text, /line-001/);
  assert.equal(text.includes("line-080"), false);
  assert.equal(text.includes("lines hidden"), false);
  panel.handleInput("\x1b[F");
  text = plain(panel.render(80));
  assert.match(text, /line-080/);
  assert.equal(text.includes("line-001"), false);
  panel.handleInput("\x1b[H");
  text = plain(panel.render(80));
  assert.match(text, /line-001/);
  panel.handleInput("pageDown");
  text = plain(panel.render(80));
  assert.equal(text.includes("line-001"), false);
  assert.match(text, /line-\d{3}/);
  assert.ok(tui.renders > 0);
});

test("panel detail wraps long text to the available width instead of clipping it", () => {
  const long = `START ${"x".repeat(200)} END`;
  const agents = [{ id: "a1", role: "reviewer", status: "completed", model: { provider: "mock", id: "mock" }, task: "T", result: long }];
  const { panel } = makePanel(agents);
  panel.render(40);
  panel.handleInput("enter");
  const lines = panel.render(40);
  assert.ok(lines.every(line => visibleWidth(line) <= 40));
  assert.ok(plain(lines).includes("END"));
});

test("active detail follows live output and allows scrolling back", () => {
  const agents = [{ id: "r1", role: "reviewer", status: "running", task: "Review", result: Array.from({ length: 40 }, (_, i) => `line-${i}`).join("\n") }];
  const { panel } = makePanel(agents);
  panel.handleInput("enter");
  assert.match(plain(panel.render(80)), /line-39/);
  panel.handleInput("up");
  agents[0].result += "\nnewest-line";
  assert.doesNotMatch(plain(panel.render(80)), /newest-line/);
  panel.handleInput("\x1b[F");
  assert.match(plain(panel.render(80)), /newest-line/);
});

test("panel stops a running agent and reuses an existing agent", () => {
  const agents = [{ id: "r1", role: "reviewer", status: "running", model: { provider: "mock", id: "mock" }, task: "Review" }];
  const { panel, stopped, actions } = makePanel(agents);
  panel.render(80);
  panel.handleInput("s");
  assert.deepEqual(stopped, ["r1"]);
  panel.handleInput("r");
  assert.deepEqual(actions, [{ type: "reuse", id: "r1" }]);
  panel.handleInput("d");
  assert.deepEqual(actions[1], { type: "forget", id: "r1" });
});
