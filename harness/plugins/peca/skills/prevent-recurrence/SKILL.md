---
name: prevent-recurrence
description: Investigates a confirmed repeated mistake and strengthens the active project's prevention mechanism using evidence, a reproducible check, and regression verification. Use when an error or user correction has genuinely recurred. Excludes speculative recurrence detection and general incident response.
---

# Prevent recurrence

## Objective

When an error genuinely recurs, identify why the previous prevention failed and improve the active project without asserting unproven causality.

## Activation conditions

- **Use when:** reliable evidence shows a prior error or correction has happened again.
- **Do NOT use when:** a similar-sounding memory is the only evidence, the task is read-only, or changes to the project are not authorized.

## Workflow

1. Locate evidence of the current failure and the earlier correction in the active project's allowed records. Do not search unrelated private sessions or projects. State expected and observed behavior.
2. Identify the existing prevention mechanism and check whether it is valid, reachable, applied, and adequately scoped. Treat missing evidence and competing explanations as uncertainties, not proven causes.
3. Within the authorized scope, fix the cause and choose the smallest effective prevention in the project: eliminate an invalid state through structure or types, add a check or regression test, or document a judgment rule when it cannot be enforced mechanically. Avoid making the test encode a false domain assumption.
4. When safe, show the check detects the original failure, then run it after the fix with relevant regression checks. Test new independent cases before claiming generalization. Report what was actually executed and what remains unverified.
5. Leave changes reviewable. Commit or push only under an authorized Git workflow. Do not store project-specific lessons in Nika's personal preference store.
