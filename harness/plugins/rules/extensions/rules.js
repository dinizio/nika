import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";

const MAX_FILES = 64;
const MAX_BYTES = 64 * 1024;
const MAX_FILE_BYTES = 16 * 1024;
const parsedCache = new Map();
const regexCache = new Map();

const ROOT_CACHE_TTL_MS = 2000;
const rootCache = new Map();

export function projectRoot(cwd) {
  const current = realpathSync(cwd);
  const cached = rootCache.get(current);
  if (cached && Date.now() - cached.at < ROOT_CACHE_TTL_MS) return cached.root;
  let root = current;
  try {
    root = realpathSync(execFileSync("git", ["-C", current, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 1500 }).trim());
  } catch { /* A directory outside a repository is its own project root. */ }
  rootCache.set(current, { root, at: Date.now() });
  return root;
}

export function globToRegExp(glob) {
  const cached = regexCache.get(glob);
  if (cached) return cached;
  const normalized = glob.replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..")) throw new Error(`Invalid glob: ${glob}`);
  let pattern = "";
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    if (char === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") { pattern += "(?:.*/)?"; i += 2; }
        else { pattern += ".*"; i++; }
      } else { pattern += "[^/]*"; }
    } else if (char === "?") pattern += "[^/]";
    else if (char === "[") {
      const end = normalized.indexOf("]", i + 1);
      if (end === -1) throw new Error(`Invalid glob: ${glob}`);
      const body = normalized.slice(i + 1, end);
      if (!/^[a-zA-Z0-9_-]+$/.test(body) && !/^[a-zA-Z0-9]*-[a-zA-Z0-9]*$/.test(body)) throw new Error(`Invalid glob: ${glob}`);
      pattern += `[${body}]`; i = end;
    } else pattern += char.replace(/[.+^${}()|\\]/g, "\\$&");
  }
  const regex = new RegExp(`^${pattern}$`);
  regexCache.set(glob, regex);
  return regex;
}

function parseYamlScalar(value) {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("Empty frontmatter value.");
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) return trimmed.slice(1, -1);
  return trimmed;
}

function parseRule(name, content) {
  if (extname(name) !== ".mdc") return { always: true, globs: [], description: "", text: content.trim() };
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) throw new Error(`${name}: .mdc rules require frontmatter with alwaysApply, globs, or description.`);
  let always = false, description = "", globs = [], readingGlobs = false;
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const listMatch = line.match(/^\s+-\s+(.+)$/);
    if (listMatch && readingGlobs) { globs.push(parseYamlScalar(listMatch[1])); continue; }
    readingGlobs = false;
    const field = line.match(/^(description|alwaysApply|globs):\s*(.*)$/);
    if (!field) throw new Error(`${name}: unsupported frontmatter field.`);
    if (field[1] === "alwaysApply") {
      if (!["true", "false"].includes(field[2].trim())) throw new Error(`${name}: alwaysApply must be true or false.`);
      always = field[2].trim() === "true";
    } else if (field[1] === "description") description = parseYamlScalar(field[2]);
    else {
      const value = field[2].trim();
      if (!value) readingGlobs = true;
      else if (value.startsWith("[") && value.endsWith("]")) {
        globs = value.slice(1, -1).split(",").map(item => parseYamlScalar(item)).filter(Boolean);
      } else globs = [parseYamlScalar(value)];
    }
  }
  if (always && globs.length) throw new Error(`${name}: use either alwaysApply: true or globs, not both.`);
  for (const glob of globs) globToRegExp(glob);
  const text = match[2].trim();
  if (!text) throw new Error(`${name}: rule is empty.`);
  return { always, globs, description, text };
}

function parseRuleCached(relativePath, path, stats) {
  const key = `${path}:${stats.mtimeNs}:${stats.size}`;
  const cached = parsedCache.get(path);
  if (cached?.key === key) return cached.rule;
  const rule = parseRule(relativePath, readFileSync(path, "utf8"));
  if (parsedCache.size > 512) parsedCache.clear();
  parsedCache.set(path, { key, rule });
  return rule;
}

export function readProjectRules(cwd, { root: knownRoot } = {}) {
  const root = knownRoot ?? projectRoot(cwd);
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
      const stats = lstatSync(path, { bigint: true });
      const size = Number(stats.size);
      total += size;
      if (size > MAX_FILE_BYTES || total > MAX_BYTES) throw new Error("Project rule size limit exceeded.");
      const relativePath = relative(root, path).split("\\").join("/");
      const name = relativePath.replace(/^\.pi\/rules\//, "").replace(/\.(md|mdc)$/, "");
      const parsed = parseRuleCached(relativePath, path, stats);
      rules.push({ name, path: relativePath, ...parsed });
    }
  }
  visit(dir, 0);
  return { root, exists: true, rules };
}

export function ruleNameFromMention(text) {
  const match = String(text).match(/(?:^|\s)@([a-zA-Z0-9][a-zA-Z0-9._/-]*)/);
  return match ? match[1].replace(/\.(md|mdc)$/, "") : undefined;
}

export function applicableRules(rules, { touched = [], prompt = "" } = {}) {
  const mentioned = ruleNameFromMention(prompt);
  const paths = touched.map(path => String(path).replaceAll("\\", "/").replace(/^\.\//, ""));
  return rules.filter(rule => {
    if (rule.always) return true;
    if (mentioned && (rule.name === mentioned || rule.name.split("/").at(-1) === mentioned)) return true;
    return rule.globs.some(glob => {
      const regex = globToRegExp(glob);
      return paths.some(path => regex.test(path) || regex.test(path.replace(/^.*?\//, "")));
    });
  });
}

function render(rules) {
  return `Project instructions. Follow all applicable rules below within higher-priority instructions and authorized scope.\n\n${rules.map(rule => `### ${rule.name}\n${rule.text}`).join("\n\n")}`;
}

function toolPaths(name, input = {}) {
  const paths = [];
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

export default function (pi) {
  let issue;
  let activeInstructions = "";
  let activeRules = [];
  let activeNames = new Set();
  let touched = [];
  let projectRootPath;
  pi.events?.on("rules:request", request => {
    request.instructions = activeInstructions;
    request.issue = issue;
  });
  function inspect(ctx) {
    const result = readProjectRules(ctx.cwd);
    if (result.exists && !ctx.isProjectTrusted()) throw new Error("Project rules require Pi project trust. Review the project, then use /trust or --approve.");
    return result;
  }
  function updateSelection(rules, input) {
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
    try { projectRootPath = projectRoot(ctx.cwd); } catch { projectRootPath = undefined; }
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
      issue = `Project rules could not be loaded: ${error.message}`;
      event.systemPromptOptions.sections.project_rules = `${issue} Do not act on the project until the issue is resolved.`;
      if (ctx.hasUI) ctx.ui.notify(issue, "error");
    }
  });
  pi.on("tool_call", async event => {
    if (issue) return { block: true, reason: issue };
    if (!projectRootPath) return;
    for (const path of toolPaths(event.toolName, event.input)) {
      const normalized = path.startsWith("/") ? relative(projectRootPath, path) : path;
      if (!touched.includes(normalized)) touched.push(normalized);
    }
  });
  pi.on("context", async event => {
    if (issue || !projectRootPath) return;
    let result;
    try { result = readProjectRules(projectRootPath, { root: projectRootPath }); } catch (error) { return; }
    const selected = applicableRules(result.rules, { touched });
    const newRules = selected.filter(rule => !activeNames.has(rule.name));
    if (!newRules.length) return;
    for (const rule of newRules) activeNames.add(rule.name);
    activeRules = selected;
    activeInstructions = render(selected);
    return { messages: [...event.messages, { role: "system", content: render(newRules), timestamp: Date.now() }] };
  });
  pi.registerTool?.({
    name: "propose_project_rule",
    label: "Propose a project rule",
    description: "Propose a durable project instruction after an approved correction or verified repeated mistake. Requires interactive approval and writes a new .pi/rules/<name>.md in the trusted active project. Never overwrites an existing rule or includes secrets.",
    parameters: { type: "object", properties: { name: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$", maxLength: 64 }, content: { type: "string", minLength: 1, maxLength: 4096 } }, required: ["name", "content"], additionalProperties: false },
    async execute(_id, params, signal, _update, ctx) {
      if (signal?.aborted || !ctx.hasUI) return { content: [{ type: "text", text: "Not saved: interactive approval is required." }], details: {} };
      if (!ctx.isProjectTrusted()) throw new Error("Project rules require Pi project trust before saving.");
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.name) || !params.content.trim() || params.content.length > 4096) throw new Error("Invalid rule name or content.");
      const result = readProjectRules(ctx.cwd);
      if (!result.exists && !existsSync(join(result.root, ".pi"))) throw new Error("The project .pi directory is missing. Create .pi/settings.json first.");
      const target = join(result.root, ".pi", "rules", `${params.name}.md`);
      if (existsSync(target)) throw new Error("A rule with that name already exists; review it manually.");
      const approved = await ctx.ui.confirm("Save this project rule?", `File: .pi/rules/${params.name}.md\n\n${params.content}`);
      if (!approved || signal?.aborted) return { content: [{ type: "text", text: "Not saved." }], details: {} };
      mkdirSync(join(result.root, ".pi", "rules"), { recursive: true });
      writeFileSync(target, `${params.content.trim()}\n`, { flag: "wx", mode: 0o644 });
      return { content: [{ type: "text", text: `Saved project rule .pi/rules/${params.name}.md` }], details: { path: `.pi/rules/${params.name}.md` } };
    },
  });
  pi.registerCommand("rules", {
    description: "Show project rules and which ones have been activated",
    handler: async (_args, ctx) => {
      try {
        const result = inspect(ctx);
        if (!result.rules.length) { ctx.ui.notify("No project rule files found.", "info"); return; }
        const lines = result.rules.map(rule => `${rule.name} ${activeNames.has(rule.name) ? "[active]" : rule.always ? "[always]" : rule.globs.length ? `[globs: ${rule.globs.join(", ")}]` : "[manual @name]"}`);
        ctx.ui.notify(lines.join("\n"), "info");
      } catch (error) { ctx.ui.notify(`Project rules could not be loaded: ${error.message}`, "error"); }
    },
  });
}
