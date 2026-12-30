import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

const MAX_FILES = 64;
const MAX_BYTES = 64 * 1024;
const MAX_FILE_BYTES = 16 * 1024;

export function projectRoot(cwd) {
  const current = realpathSync(cwd);
  try {
    const root = execFileSync("git", ["-C", current, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 1500 }).trim();
    return realpathSync(root);
  } catch { return current; }
}

function parseRule(name, content) {
  if (extname(name) !== ".mdc") return content;
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) throw new Error(`${name}: .mdc rules require frontmatter with alwaysApply: true.`);
  let always = false;
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (/^alwaysApply:\s*true\s*$/.test(line)) { always = true; continue; }
    if (/^description:\s*[^\r\n]*$/.test(line)) continue;
    throw new Error(`${name}: conditional or unsupported frontmatter is not supported.`);
  }
  if (!always) throw new Error(`${name}: only alwaysApply: true is supported.`);
  return match[2];
}

export function readProjectRules(cwd) {
  const root = projectRoot(cwd);
  const configDir = join(root, ".pi");
  const dir = join(configDir, "rules");
  try {
    if (lstatSync(configDir).isSymbolicLink() || lstatSync(dir).isSymbolicLink()) throw new Error("Project rule directories must not be symbolic links.");
  } catch (error) {
    if (error.code === "ENOENT") return { root, exists: false, rules: [] };
    throw error;
  }
  const rules = [];
  let total = 0;
  function visit(folder, depth) {
    if (depth > 5) throw new Error("Project rules exceed maximum directory depth.");
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(folder, entry.name);
      if (entry.isSymbolicLink()) throw new Error("Symbolic links are not permitted in project rules.");
      if (entry.isDirectory()) { visit(path, depth + 1); continue; }
      if (!entry.isFile() || ![".md", ".mdc"].includes(extname(entry.name))) continue;
      if (rules.length >= MAX_FILES) throw new Error("Too many project rule files.");
      const size = lstatSync(path).size;
      total += size;
      if (size > MAX_FILE_BYTES || total > MAX_BYTES) throw new Error("Project rule size limit exceeded.");
      const name = relative(root, path).split("\\").join("/");
      const text = parseRule(name, readFileSync(path, "utf8")).trim();
      if (!text) throw new Error(`${name}: rule is empty.`);
      rules.push({ name, text });
    }
  }
  visit(dir, 0);
  return { root, exists: true, rules };
}

export default function (pi) {
  let issue;
  let activeInstructions = "";
  pi.events?.on("rules:request", request => {
    request.instructions = activeInstructions;
    request.issue = issue;
  });
  function inspect(ctx) {
    const result = readProjectRules(ctx.cwd);
    if (result.exists && !ctx.isProjectTrusted()) throw new Error("Project rules require Pi project trust. Review the project, then use /trust or --approve.");
    return result;
  }
  pi.on("before_agent_start", async (event, ctx) => {
    issue = undefined;
    activeInstructions = "";
    try {
      const result = inspect(ctx);
      if (!result.rules.length) return;
      const body = result.rules.map(rule => `### ${rule.name}\n${rule.text}`).join("\n\n");
      activeInstructions = `Project instructions. Follow all applicable rules below within higher-priority instructions and authorized scope.\n\n${body}`;
      event.systemPromptOptions.sections.project_rules = activeInstructions;
    } catch (error) {
      issue = `Project rules could not be loaded: ${error.message}`;
      event.systemPromptOptions.sections.project_rules = `${issue} Do not act on the project until the issue is resolved.`;
      if (ctx.hasUI) ctx.ui.notify(issue, "error");
    }
  });
  pi.on("tool_call", async () => issue ? { block: true, reason: issue } : undefined);
  pi.registerCommand("rules", {
    description: "Show mandatory project rules and loading errors",
    handler: async (_args, ctx) => {
      try {
        const result = inspect(ctx);
        ctx.ui.notify(result.rules.length ? result.rules.map(rule => rule.name).join("\n") : "No project rule files found.", "info");
      } catch (error) { ctx.ui.notify(`Project rules could not be loaded: ${error.message}`, "error"); }
    },
  });
}
