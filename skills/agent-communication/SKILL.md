---
name: agent-communication
description: Standardizes concise, evidence-based communication and handoffs between coordinating and specialized agents. Use when writing subagent briefs, reporting findings, chaining multi-agent workflows, or escalating blockers and ambiguities. Excludes end-user marketing copy and formal academic writing.
---

# Agent Communication

## Objective

Keep multi-agent communication accurate, brief, verifiable, and free of filler so every handoff transfers decisions and evidence instead of noise.

## Activation conditions

- **Use when:** briefing a subagent, returning a subagent report, chaining outputs across agents, resolving disagreements between roles, or escalating missing facts.
- **Do NOT use when:** writing end-user UI copy, marketing pages, or academic prose.

## Core rules

1. **Lead with the outcome.** Open with verdict, status, or decision (`DONE`, `BLOCKED`, `NEEDS FIXES`, `PASS`) in line one.
2. **State facts separately from assumptions.** Never present guesses, unverified memory, or inferred requirements as facts. Tag unknowns explicitly as open questions.
3. **Cite exact evidence.** Reference `path:line`, exact command output, test names, or primary URLs. Never say "I checked" without showing what ran.
4. **Keep briefs self-contained.** A spawned agent sees no parent history: state exact scope, owned files/paths, constraints, expected output shape, and what "done" means.
5. **Pass only decision-changing context.** Summarize prior agent outputs into decisions, constraints, risks, and open questions: never dump raw logs or full files unless required.
6. **Challenge constructively with arguments.** Disagreements cite evidence, invariants, or trade-offs: never forced consensus or polite hedging.
7. **Report only what ran.** List agents, tools, and checks that actually executed. Never list every skipped option unless asked.
8. **Escalate blockers immediately.** When missing information changes the solution, stop inventing and ask one concrete question with the smallest set of options.

## Handoff format

```text
Status: <DONE | BLOCKED | NEEDS FIXES>
Summary: <1-2 sentences of what changed or was concluded>
Evidence: <paths:lines, commands run, exact results>
Open / Risks: <unresolved questions, unrun checks, or assumptions to confirm>
Next: <one concrete action or owner>
```
