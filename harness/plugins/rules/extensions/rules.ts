import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { AgentToolResult, ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { globToRegExp } from "./globs.ts";
import { applicableRules, projectRoot, readProjectRules, type ProjectRule } from "./project-rules.ts";

export { applicableRules, globToRegExp, projectRoot, readProjectRules };
export type { ProjectRule, ProjectRulesResult } from "./project-rules.ts";

function textResult<TDetails>(text: string, details: TDetails): AgentToolResult<TDetails> {
  return { content: [{ type: "text", text }], details };
}

function render(rules: ProjectRule[]): string {
  return `Project instructions. Follow all applicable rules below within higher-priority instructions and authorized scope.\n\n${rules.map(rule => `### ${rule.name}\n${rule.text}`).join("\n\n")}`;
}

function toolPaths(name: string, input: Record<string, unknown>): string[] {
  const paths: string[] = [];
  if (["read", "write", "edit", "grep", "find", "ls"].includes(name)) {
    const value = input.path ?? input.file ?? input.pattern;
    if (typeof value === "string") paths.push(value);
  }
  if (name === "bash" && typeof input.command === "string") {
    for (const token of input.command.split(/\s+/)) {
      if (/^[a-zA-Z0-9._/-]+$/.test(token) && token.includes("/")) paths.push(token);
    }
  }
  return paths;
}

interface RulesRequest {
  instructions?: string;
  issue?: string;
}

const proposeParameters = Type.Object({
  name: Type.String({ pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$", maxLength: 64 }),
  content: Type.String({ minLength: 1, maxLength: 4096 }),
}, { additionalProperties: false });

export default function (pi: ExtensionAPI): void {
  let issue: string | undefined;
  let activeInstructions = "";
  let activeRules: ProjectRule[] = [];
  let activeNames = new Set<string>();
  let touched: string[] = [];
  let projectRootPath: string | undefined;

  pi.events?.on("rules:request", request => {
    if (!request || typeof request !== "object") return;
    const target = request as RulesRequest;
    target.instructions = activeInstructions;
    target.issue = issue;
  });

  function inspect(ctx: ExtensionContext): ReturnType<typeof readProjectRules> {
    const result = readProjectRules(ctx.cwd);
    if (result.exists && !ctx.isProjectTrusted()) {
      throw new Error("Project rules require Pi project trust. Review the project, then use /trust or --approve.");
    }
    return result;
  }

  function updateSelection(rules: ProjectRule[], input: { touched?: string[]; prompt?: string }): ProjectRule[] {
    const selected = applicableRules(rules, input);
    const names = new Set(selected.map(rule => rule.name));
    const changed = selected.some(rule => !activeNames.has(rule.name));
    if (changed) {
      activeRules = selected;
      activeNames = names;
      activeInstructions = render(selected);
    }
    return activeRules;
  }

  pi.on("session_start", async (_event, ctx) => {
    touched = [];
    activeRules = [];
    activeNames = new Set();
    activeInstructions = "";
    issue = undefined;
    try {
      projectRootPath = projectRoot(ctx.cwd);
    } catch {
      projectRootPath = undefined;
    }
  });

  pi.on("before_agent_start", async (event, ctx) => {
    issue = undefined;
    activeRules = [];
    activeNames = new Set();
    activeInstructions = "";
    try {
      const result = inspect(ctx);
      projectRootPath = result.root;
      if (!result.rules.length) return;
      const selected = updateSelection(result.rules, { touched, prompt: event.messageType === "user" ? event.prompt : "" });
      if (selected.length) {
        event.systemPromptOptions.sections.project_rules = activeInstructions;
      }
    } catch (error) {
      issue = `Project rules could not be loaded: ${(error as Error).message}`;
      event.systemPromptOptions.sections.project_rules = `${issue} Do not act on the project until the issue is resolved.`;
      if (ctx.hasUI) ctx.ui.notify(issue, "error");
    }
  });

  pi.on("tool_call", async event => {
    if (issue) return { block: true, reason: issue };
    if (!projectRootPath) return;
    for (const path of toolPaths(event.toolName, event.input as unknown as Record<string, unknown>)) {
      const normalized = path.startsWith("/") ? relative(projectRootPath, path) : path;
      if (!touched.includes(normalized)) touched.push(normalized);
    }
  });

  pi.on("context", async event => {
    if (issue || !projectRootPath) return;
    let result: ReturnType<typeof readProjectRules>;
    try {
      result = readProjectRules(projectRootPath, { root: projectRootPath });
    } catch {
      return;
    }
    const selected = applicableRules(result.rules, { touched });
    const newRules = selected.filter(rule => !activeNames.has(rule.name));
    if (!newRules.length) return;
    for (const rule of newRules) activeNames.add(rule.name);
    activeRules = selected;
    activeInstructions = render(selected);
    return { messages: [...event.messages, { role: "system", content: render(newRules), timestamp: Date.now() }] };
  });

  pi.registerTool?.<typeof proposeParameters, { path?: string }>({
    name: "propose_project_rule",
    label: "Propose a project rule",
    description: "Propose a durable project instruction after an approved correction or verified repeated mistake. Requires interactive approval and writes a new .pi/rules/<name>.md in the trusted active project. Never overwrites an existing rule or includes secrets.",
    parameters: proposeParameters,
    async execute(_id, params, signal, _update, ctx) {
      if (signal?.aborted || !ctx.hasUI) return textResult("Not saved: interactive approval is required.", {});
      if (!ctx.isProjectTrusted()) throw new Error("Project rules require Pi project trust before saving.");
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.name) || !params.content.trim() || params.content.length > 4096) {
        throw new Error("Invalid rule name or content.");
      }
      const result = readProjectRules(ctx.cwd);
      if (!result.exists && !existsSync(join(result.root, ".pi"))) {
        throw new Error("The project .pi directory is missing. Create .pi/settings.json first.");
      }
      const target = join(result.root, ".pi", "rules", `${params.name}.md`);
      if (existsSync(target)) throw new Error("A rule with that name already exists; review it manually.");
      const approved = await ctx.ui.confirm("Save this project rule?", `File: .pi/rules/${params.name}.md\n\n${params.content}`);
      if (!approved || signal?.aborted) return textResult("Not saved.", {});
      mkdirSync(join(result.root, ".pi", "rules"), { recursive: true });
      writeFileSync(target, `${params.content.trim()}\n`, { flag: "wx", mode: 0o644 });
      return textResult(`Saved project rule .pi/rules/${params.name}.md`, { path: `.pi/rules/${params.name}.md` });
    },
  });

  pi.registerCommand("rules", {
    description: "Show project rules and which ones have been activated",
    handler: async (_args, ctx) => {
      try {
        const result = inspect(ctx);
        if (!result.rules.length) {
          ctx.ui.notify("No project rule files found.", "info");
          return;
        }
        const lines = result.rules.map(rule => `${rule.name} ${activeNames.has(rule.name) ? "[active]" : rule.always ? "[always]" : rule.globs.length ? `[globs: ${rule.globs.join(", ")}]` : "[manual @name]"}`);
        ctx.ui.notify(lines.join("\n"), "info");
      } catch (error) {
        ctx.ui.notify(`Project rules could not be loaded: ${(error as Error).message}`, "error");
      }
    },
  });
}
