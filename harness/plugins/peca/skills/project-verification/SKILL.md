---
name: project-verification
description: Discovers and documents how to verify a project's real user-facing behavior, including isolated launch, evidence, and cleanup. Use when a project lacks a reliable repeatable verification workflow or when asked to create or update its verification skill. Excludes generic test strategy and unrelated project changes.
---

# Project verification

## Objective

Give the active project a repeatable way to exercise real behavior and record evidence without changing Nika or relying only on mocks.

## Activation conditions

- **Use when:** asked to establish or update a project's verification workflow, or a substantive task lacks a reproducible way to verify the affected user journey.
- **Do NOT use when:** the user requested read-only work, creating project files is outside scope, or existing instructions already cover the relevant journey.

## Workflow

1. Inspect the project's existing instructions, tests, launch scripts, entry points, environments, and cleanup procedures. Identify the affected user-facing surface and its observable outcome. Do not guess missing setup or credentials.
2. Prefer existing project tools. Choose an isolated instance and test data where possible. Identify ports, network access, side effects, secrets, costs, and what must not be touched. Do not run destructive or external actions without authorization.
3. When writing a project skill is authorized and useful, create or update `.agents/skills/verify-project/SKILL.md` in the active project, subject to its conventions and Pi project trust. Include exact launch, readiness, interaction, observable evidence, cleanup, and known limitations. Do not overwrite unrelated instructions or include secrets.
4. Exercise one affected journey through the actual surface when safe. Record the precise command or interaction and observed outcome. Verify relevant side effects and cleanup. If blocked, report the missing evidence and do not label the workflow proven.
5. For a confirmed defect, add a reproducible regression check when feasible. Show that the check detects the original failure when safe and that it passes after the fix. Run relevant existing checks; do not claim unseen-case generalization without testing independent cases.
