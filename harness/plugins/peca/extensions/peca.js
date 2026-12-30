import { readFileSync } from "node:fs";

const policy = readFileSync(new URL("../policy.md", import.meta.url), "utf8");

const reviewInstruction = [
  "PECA check: review the user's request, your work, and the available evidence.",
  "Compare the outcome with independent references where available, such as user requirements, observed checks, authoritative sources, or domain constraints. If an explicitly configured nika_run_verifier is available and applicable, run it. A plausible property is not a proven invariant. Distinguish observed failures, unverified risks, and successful checks; do not infer a causal explanation without evidence.",
  "For any subject, consider lessons from outcomes, subagent reports, and user feedback. If there is a specific, reusable lesson supported by evidence, call nika_propose_memory with the lesson, evidence, scope, and when known the expected and observed outcome, possible cause, and verification actually performed. Mark hypotheses and unverified claims explicitly. Approval is not validation. Do not include secrets.",
  "If a known error has genuinely recurred, investigate whether the relevant memory was retrieved, accurate, applied, or contradicted, and whether the check was sufficient; a duplicate lesson alone does not prove recurrence. If no useful lesson exists, do not call the tool. Do not invent evidence, claim independent validation that did not occur, or claim a memory was saved without confirmation. Produce a complete final answer to the user, preserving the substance of your previous answer and correcting it if necessary.",
].join(" ");

export default function (pi) {
  let reviewPending = false;
  let successfulRun = false;

  pi.on("before_agent_start", async event => {
    event.systemPromptOptions.sections.nika_peca = policy;
    reviewPending = true;
    successfulRun = false;
  });

  pi.on("agent_end", async event => {
    const lastAssistant = [...event.messages].reverse().find(message => message.role === "assistant");
    successfulRun = Boolean(lastAssistant && lastAssistant.stopReason !== "error" && lastAssistant.stopReason !== "aborted");
  });

  pi.on("agent_before_settle", async event => {
    if (!reviewPending || !successfulRun) return;
    reviewPending = false;
    return {
      entries: [...event.entries, {
        type: "custom_message",
        customType: "nika-peca-review",
        content: reviewInstruction,
        display: false,
      }],
      continue: true,
    };
  });

  pi.on("agent_settled", async () => {
    reviewPending = false;
    successfulRun = false;
  });
}
