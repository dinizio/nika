import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export interface ChildCommand {
  binary: string;
  args: string[];
  sandboxAgentDir?: string;
}

export interface SandboxOptions {
  id: string;
  cwd: string;
  stateDir: string | null;
  sandbox: boolean;
}

export function boxedCommand(piArgs: string[], options: SandboxOptions): ChildCommand {
  if (!options.sandbox) return { binary: "pi", args: piArgs };
  if (process.platform !== "linux") throw new Error("The subagent sandbox currently supports Linux only.");
  if (!options.stateDir) throw new Error("The subagent sandbox requires a state directory.");
  const sandboxAgentDir = join(options.stateDir, "sandbox", options.id);
  mkdirSync(sandboxAgentDir, { recursive: true, mode: 0o700 });
  const sourceAgentDir = process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
  for (const file of ["auth.json", "models.json", "settings.json"]) {
    const source = join(sourceAgentDir, file);
    if (!existsSync(source)) continue;
    const target = join(sandboxAgentDir, file);
    copyFileSync(source, target);
    try {
      writeFileSync(target, readFileSync(target), { mode: 0o600 });
    } catch {
      /* Preserve the copied file when chmod is unavailable. */
    }
  }
  const args = [
    "--die-with-parent",
    "--new-session",
    "--unshare-pid",
    "--unshare-ipc",
    "--unshare-uts",
    "--ro-bind", "/", "/",
    "--dev", "/dev",
    "--proc", "/proc",
    "--tmpfs", "/tmp",
    "--bind", options.cwd, options.cwd,
    "--bind", options.stateDir, options.stateDir,
    "--chdir", options.cwd,
    "--", "pi", ...piArgs, "--agent-dir", sandboxAgentDir,
  ];
  return { binary: "bwrap", args, sandboxAgentDir };
}
