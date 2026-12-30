import { readFileSync } from "node:fs";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const policy = readFileSync(new URL("../policy.md", import.meta.url), "utf8");

const reviewInstruction = [
  "PECA check: review the user's request, your work, and the available evidence.",
  "Compare the outcome with independent references where available, such as user requirements, observed checks, authoritative sources, or domain constraints. If an explicitly configured run_verifier is available and applicable, run it. A plausible property is not a proven invariant. Distinguish observed failures, unverified risks, and successful checks; do not infer a causal explanation without evidence. If original, regression, and new-case verifiers are configured, use learning_baseline before a fix and learning_verify after it; only report learned when the deterministic comparison passes.",
  "For confirmed project-specific errors, investigate the cause with evidence and, within authorized scope, fix the issue and add a proportionate prevention mechanism in the current project, such as a test, type, linter, architectural boundary, AGENTS.md instruction, or project skill. When a durable rule is appropriate, consider propose_project_rule with interactive approval; never overwrite existing rules. Verify the original case and relevant regressions where feasible; report unverified gaps. Never make changes to Nika unless Nika itself is the active project. Do not commit or push without authorization.",
  "For any subject, consider lessons from outcomes, subagent reports, and user feedback. Use propose_memory only for durable cross-project personal preferences, not project-specific lessons. Include evidence and checks actually performed. Mark hypotheses and unverified claims explicitly. Approval is not validation. Do not include secrets.",
  "If a known error has genuinely recurred, investigate whether the relevant memory was retrieved, accurate, applied, or contradicted, and whether the check was sufficient; a duplicate lesson alone does not prove recurrence. If no useful lesson exists, do not call the tool. Do not invent evidence, claim independent validation that did not occur, or claim a memory was saved without confirmation. Produce a complete final answer to the user, preserving the substance of your previous answer and correcting it if necessary.",
].join(" ");

export function requestsReview(prompt = ""): boolean {
  const text = String(prompt);
  return /\b(wrong|incorrect|mistake|correction|feedback|remember|review|verify|corrige|corregir|incorrect[oa]|error|equivocaste|correcci[oó]n|recuerda|revisa|verifica|est[aá] mal)\b/i.test(text)
    || /\b(not what i (asked|meant|wanted)|you forgot|should have|should be|next time|from now on|stop doing|don't do|do not do|instead of|that's not right|that is not right|no, (that|this|it)|no, |no,)\b/i.test(text)
    || /\b(no es lo que|te olvidaste|debiste|deber[ií]a|la pr[oó]xima vez|de ahora en adelante|no hagas|en vez de|en lugar de|eso no es|as[ií] no|no, )\b/i.test(text);
}

export default function (pi: ExtensionAPI): void {
  let reviewPending = false;
  let successfulRun = false;
  let needsReview = false;

  pi.on("before_agent_start", async event => {
    event.systemPromptOptions.sections.peca = policy;
    reviewPending = true;
    successfulRun = false;
    needsReview = event.messageType === "user" && requestsReview(event.prompt);
  });

  pi.on("tool_execution_end", async () => {
    needsReview = true;
  });

  pi.on("agent_end", async event => {
    const lastAssistant = [...event.messages].reverse().find(message => message.role === "assistant");
    const stopReason = lastAssistant && lastAssistant.role === "assistant" ? lastAssistant.stopReason : undefined;
    successfulRun = Boolean(lastAssistant && stopReason !== "error" && stopReason !== "aborted");
  });

  pi.on("agent_before_settle", async event => {
    if (!reviewPending || !successfulRun || !needsReview) return;
    reviewPending = false;
    return {
      entries: [
        ...event.entries,
        {
          type: "custom_message",
          customType: "peca-review",
          content: reviewInstruction,
          display: false,
        },
      ],
      continue: true,
    };
  });

  pi.on("agent_settled", async () => {
    reviewPending = false;
    successfulRun = false;
    needsReview = false;
  });
}
