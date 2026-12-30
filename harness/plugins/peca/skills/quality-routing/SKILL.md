---
name: quality-routing
description: Routes software quality work by roadmap, phase, task, and risk to the appropriate lifecycle skill. Use when coordinating cross-cutting SDLC work or deciding which lifecycle skill applies. Excludes executing individual technical/stack implementations directly.
---

# SDLC quality routing

## Objective

Select only the lifecycle and specialist skills needed for the current task, risk level, and binding obligations without forcing sequential bureaucracy.

## Activation conditions

- **Use when:** coordinating multi-phase SDLC work or deciding which lifecycle or specialist skill owns a task.
- **Do NOT use when:** the request is already clearly scoped to a single stack or specialist skill.

Start from the requested outcome, current task, risk, constraints, and binding obligations. Use only the relevant skills below-no sequential gates or mandatory documents.

- [Requirements](../requirements/SKILL.md): stakeholder needs, scope, acceptance, and change.
- [Architecture and design](../design/SKILL.md): design decisions, threats, controls, and quality attributes.
- [Implementation](../implementation/SKILL.md): building, review, and integration.
- [Testing](../testing/SKILL.md): verification, validation, and evidence.
- [Deployment](../deployment/SKILL.md): release readiness, rollout, and recovery.
- [Operations](../operations/SKILL.md): monitoring, incidents, maintenance, and retirement.

## Routing rules

- Scale controls and evidence to risk; honor binding legal, contractual, and mandatory security obligations (risk acceptance alone cannot waive them).
- Missing or failed preflight checks require a hold or an authorized, documented risk decision.
- Post-deployment failure calls for containment and data-safe recovery; historical change failure rate alone never justifies rolling back a healthy release.
- Use PDCA to adjust improvements based on observed outcomes rather than universal metric thresholds.
