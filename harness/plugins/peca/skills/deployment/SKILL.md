---
name: deployment
description: Plans and assesses safe deployment, operational transition, recovery, and contextual delivery measurement. Use for release readiness, rollout strategies, rollback/recovery planning, and DORA delivery metrics. Excludes day-to-day incident response/decommissioning (use operations) and branch/PR mechanics (use git-workflow).
---

# Transition and deployment

## Objective

Plan and verify safe, reversible software releases with proportionate readiness checks and contextual DORA metrics.

## Activation conditions

- **Use when:** preparing release readiness, progressive rollouts, rollback/recovery plans, or interpreting DORA delivery metrics.
- **Do NOT use when:** triaging live production incidents or retiring systems (use [operations](../operations/SKILL.md)) or automating Git PR mechanics.

Use for a release, deployment task, or transition plan. Scale checks to change impact, security, service commitments, and binding obligations; reuse existing tickets and automation.

1. **Preflight:** Confirm intended change, artifact/config versions, affected users, dependencies, owner, authorization, environment compatibility, test results, monitoring, and support readiness. Missing or failed preflight checks require a pause or an authorized, documented risk decision-never treat them as a deployed failure. Unmet binding legal, contractual, or mandatory security requirements must be resolved or formally excepted before release.
2. **Release strategy:** Choose staged exposure or a maintenance window with observable stop and recovery conditions. Verify backup integrity and restore feasibility where data is at risk.
3. **Recovery plan:** Choose roll-forward, compatible rollback, or backup/restore based on actual failure and data state before changing production (code-only rollback can corrupt or strand migrated data).
4. **Deploy & verify:** Verify service health, critical user journeys, dependencies, security signals, and data integrity. On degradation or security incident, contain harm and execute the safest recovery for current data state. Hand over ongoing monitoring and open issues to [operations](../operations/SKILL.md).

## Delivery metrics (DORA)

Use throughput (change lead time, deployment frequency, failed deployment recovery time) and instability (change fail rate, deployment rework rate) as contextual improvement signals-never as universal targets, individual rankings, or automatic rollback triggers for a healthy release. Define population, window, and attribution; record unknowns rather than treating them as zero.
