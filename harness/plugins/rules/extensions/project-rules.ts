import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { globToRegExp } from "./globs.ts";

const MAX_FILES = 64;
const MAX_BYTES = 64 * 1024;
const MAX_FILE_BYTES = 16 * 1024;
const ROOT_CACHE_TTL_MS = 2000;

export interface ParsedRule {
  always: boolean;
  globs: string[];
  description: string;
  text: string;
}

export interface ProjectRule extends ParsedRule {
  name: string;
  path: string;
}

export interface ProjectRulesResult {
  root: string;
  exists: boolean;
  rules: ProjectRule[];
}

const parsedCache = new Map<string, { key: string; rule: ParsedRule }>();
const rootCache = new Map<string, { root: string; at: number }>();

export function projectRoot(cwd: string): string {
  const current = realpathSync(cwd);
  const cached = rootCache.get(current);
  if (cached && Date.now() - cached.at < ROOT_CACHE_TTL_MS) return cached.root;
  let root = current;
  try {
    root = realpathSync(
      execFileSync("git", ["-C", current, "rev-parse", "--show-toplevel"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 1500,
      }).trim(),
    );
  } catch {
    /* A directory outside a repository is its own project root. */
  }
  rootCache.set(current, { root, at: Date.now() });
  return root;
}

function parseYamlScalar(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("Empty frontmatter value.");
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseRule(name: string, content: string): ParsedRule {
  if (extname(name) !== ".mdc") return { always: true, globs: [], description: "", text: content.trim() };
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!match) throw new Error(`${name}: .mdc rules require frontmatter with alwaysApply, globs, or description.`);
  let always = false;
  let description = "";
  let globs: string[] = [];
  let readingGlobs = false;
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const listMatch = line.match(/^\s+-\s+(.+)$/);
    if (listMatch && readingGlobs) {
      globs.push(parseYamlScalar(listMatch[1]));
      continue;
    }
    readingGlobs = false;
    const field = line.match(/^(description|alwaysApply|globs):\s*(.*)$/);
    if (!field) throw new Error(`${name}: unsupported frontmatter field.`);
    if (field[1] === "alwaysApply") {
      if (!["true", "false"].includes(field[2].trim())) throw new Error(`${name}: alwaysApply must be true or false.`);
      always = field[2].trim() === "true";
    } else if (field[1] === "description") {
      description = parseYamlScalar(field[2]);
    } else {
      const value = field[2].trim();
      if (!value) readingGlobs = true;
      else if (value.startsWith("[") && value.endsWith("]")) {
        globs = value.slice(1, -1).split(",").map(item => parseYamlScalar(item)).filter(Boolean);
      } else {
        globs = [parseYamlScalar(value)];
      }
    }
  }
  if (always && globs.length) throw new Error(`${name}: use either alwaysApply: true or globs, not both.`);
  for (const glob of globs) globToRegExp(glob);
  const text = match[2].trim();
  if (!text) throw new Error(`${name}: rule is empty.`);
  return { always, globs, description, text };
}

function parseRuleCached(relativePath: string, path: string, stats: { mtimeNs: bigint; size: bigint }): ParsedRule {
  const key = `${path}:${stats.mtimeNs}:${stats.size}`;
  const cached = parsedCache.get(path);
  if (cached?.key === key) return cached.rule;
  const rule = parseRule(relativePath, readFileSync(path, "utf8"));
  if (parsedCache.size > 512) parsedCache.clear();
  parsedCache.set(path, { key, rule });
  return rule;
}

export function readProjectRules(cwd: string, options: { root?: string } = {}): ProjectRulesResult {
  const root = options.root ?? projectRoot(cwd);
  const configDir = join(root, ".agents");
  const dir = join(configDir, "rules");
  try {
    if (lstatSync(configDir).isSymbolicLink() || lstatSync(dir).isSymbolicLink()) {
      throw new Error("Project rule directories must not be symbolic links.");
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { root, exists: false, rules: [] };
    throw error;
  }
  const rules: ProjectRule[] = [];
  let total = 0;
  function visit(folder: string, depth: number): void {
    if (depth > 5) throw new Error("Project rules exceed maximum directory depth.");
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(folder, entry.name);
      if (entry.isSymbolicLink()) throw new Error("Symbolic links are not permitted in project rules.");
      if (entry.isDirectory()) {
        visit(path, depth + 1);
        continue;
      }
      if (!entry.isFile() || ![".md", ".mdc"].includes(extname(entry.name))) continue;
      if (rules.length >= MAX_FILES) throw new Error("Too many project rule files.");
      const stats = lstatSync(path, { bigint: true });
      const size = Number(stats.size);
      total += size;
      if (size > MAX_FILE_BYTES || total > MAX_BYTES) throw new Error("Project rule size limit exceeded.");
      const relativePath = relative(root, path).split("\\").join("/");
      const name = relativePath.replace(/^\.agents\/rules\//, "").replace(/\.(md|mdc)$/, "");
      const parsed = parseRuleCached(relativePath, path, stats);
      rules.push({ name, path: relativePath, ...parsed });
    }
  }
  visit(dir, 0);
  return { root, exists: true, rules };
}

export function ruleNameFromMention(text: string): string | undefined {
  const match = String(text).match(/(?:^|\s)@([a-zA-Z0-9][a-zA-Z0-9._/-]*)/);
  return match ? match[1].replace(/\.(md|mdc)$/, "") : undefined;
}

export function applicableRules(rules: ProjectRule[], { touched = [], prompt = "" }: { touched?: string[]; prompt?: string } = {}): ProjectRule[] {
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
