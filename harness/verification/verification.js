import { readFileSync } from "node:fs";

const MAX_OUTPUT = 16000;

export function registerVerifiers(pi, verifiers) {
  const names = Object.keys(verifiers);
  if (!names.length) return;
  pi.registerTool({
    name: "nika_run_verifier",
    label: "Run a configured verifier",
    description: `Run one user-configured verifier with fixed arguments in the current directory. Available: ${names.join(", ")}. A passing check proves only the conditions it actually exercises.`,
    parameters: { type: "object", properties: { name: { type: "string", enum: names } }, required: ["name"], additionalProperties: false },
    async execute(_id, params, signal, _update, ctx) {
      if (!Object.hasOwn(verifiers, params.name)) throw new Error("Unknown verifier.");
      if (signal?.aborted) throw new Error("Verifier cancelled.");
      const verifier = verifiers[params.name];
      const result = await pi.exec(verifier.command, verifier.args, { cwd: ctx.cwd, signal, timeout: verifier.timeout * 1000, maxBuffer: 1024 * 1024 });
      if (signal?.aborted) throw new Error("Verifier cancelled.");
      const passed = result.code === 0 && !result.killed && !result.truncated;
      const output = `${result.stdout ?? ""}${result.stderr ? `\n${result.stderr}` : ""}`.slice(0, MAX_OUTPUT);
      return {
        content: [{ type: "text", text: `Verifier: ${params.name}\nStatus: ${passed ? "passed" : "failed or incomplete"}\nExit: ${result.code ?? "unknown"}\n${output}${output.length === MAX_OUTPUT ? "\n[Output truncated.]" : ""}` }],
        details: { name: params.name, passed, exitCode: result.code, killed: Boolean(result.killed), truncated: Boolean(result.truncated) },
        isError: !passed,
      };
    },
  });
}

export default function (pi) {
  const verifiers = JSON.parse(readFileSync("__NIKA_VERIFIERS_FILE__", "utf8"));
  registerVerifiers(pi, verifiers);
}
