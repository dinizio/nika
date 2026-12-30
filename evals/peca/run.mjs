import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

export function runProcess(command, args, options) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: options.env, stdio: ["ignore", "pipe", "ignore"] });
    let stdout = "";
    let failed = false;
    const timer = setTimeout(() => { failed = true; child.kill("SIGKILL"); }, options.timeout);
    child.stdout.on("data", chunk => {
      stdout += chunk;
      if (Buffer.byteLength(stdout) > options.maxBuffer) { failed = true; child.kill("SIGKILL"); }
    });
    child.on("error", () => { clearTimeout(timer); reject(new Error("Could not start Pi.")); });
    child.on("close", code => {
      clearTimeout(timer);
      if (failed || code !== 0) reject(new Error("Pi failed or exceeded its limits."));
      else resolvePromise({ stdout });
    });
  });
}
const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));

export function parseEvents(output) {
  const events = output.split("\n").filter(Boolean).map(line => JSON.parse(line));
  const messages = events.filter(event => event.type === "message_end" && event.message?.role === "assistant").map(event => event.message);
  const final = messages.at(-1);
  const text = (final?.content ?? []).filter(part => part.type === "text").map(part => part.text).join("\n");
  const tokens = messages.reduce((sum, message) => sum + (message.usage?.totalTokens ?? 0), 0);
  return { text, tokens, completed: Boolean(final && !["error", "aborted"].includes(final.stopReason) && events.some(event => event.type === "agent_settled" && !event.aborted)) };
}

export async function evaluate(tasks, options = {}) {
  if (!Array.isArray(tasks) || !tasks.length || tasks.some(task => typeof task.id !== "string" || !task.id || typeof task.prompt !== "string" || !task.prompt || typeof task.expectedContains !== "string" || !task.expectedContains)) throw new Error("Tasks must be a non-empty array of {id, prompt, expectedContains} objects.");
  if (new Set(tasks.map(task => task.id)).size !== tasks.length) throw new Error("Task IDs must be unique.");
  const trial = options.trials ?? 1;
  if (!Number.isInteger(trial) || trial < 1 || trial > 10) throw new Error("Trials must be an integer from 1 to 10.");
  const temp = await mkdtemp(join(tmpdir(), "peca-eval-"));
  const runs = [];
  try {
    for (const task of tasks) {
      for (let i = 0; i < trial; i++) {
        for (const variant of (i % 2 ? ["peca", "control"] : ["control", "peca"])) {
          const args = ["--mode", "json", "--no-session", "--no-extensions", "--no-skills", "--no-mcp", "--no-tools", "-e", join(root, "harness/plugins/memory/extensions/memory.ts")];
          if (options.agentDir) args.push("--agent-dir", options.agentDir);
          if (options.provider && options.model) args.push("--provider", options.provider, "--model", options.model);
          if (variant === "peca") args.push("-e", join(root, "harness/plugins/peca/extensions/peca.ts"));
          args.push("-p", "--", task.prompt);
          const start = performance.now();
          try {
            const result = await (options.exec ?? runProcess)("pi", args, { cwd: temp, env: { ...process.env, XDG_STATE_HOME: join(temp, "state") }, timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
            const parsed = parseEvents(result.stdout);
            runs.push({ task: task.id, trial: i + 1, variant, elapsedMs: Math.round(performance.now() - start), ...parsed, passed: parsed.completed && parsed.text.includes(task.expectedContains) });
          } catch {
            runs.push({ task: task.id, trial: i + 1, variant, elapsedMs: Math.round(performance.now() - start), completed: false, passed: false, error: "Run failed, timed out, or returned invalid output." });
          }
        }
      }
    }
    return { runs, note: "Substring checks are narrow task-specific signals, not general proof of quality. Review outputs and failures; compare costs and multiple independent tasks." };
  } finally { await rm(temp, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , file, provider, model, count] = process.argv;
  if (!file || Boolean(provider) !== Boolean(model)) {
    console.error("Usage: node evals/peca/run.mjs TASKS.json [PROVIDER MODEL [TRIALS]]");
    process.exitCode = 2;
  } else {
    try {
      const tasks = JSON.parse(await readFile(file, "utf8"));
      const results = await evaluate(tasks, { provider, model, trials: count ? Number(count) : 1 });
      console.log(JSON.stringify(results, null, 2));
      if (results.runs.some(run => !run.completed)) process.exitCode = 1;
    } catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
