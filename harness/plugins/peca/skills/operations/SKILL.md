---
name: operations
description: Operates, maintains, secures, and retires software, and drives incident response and process improvement using proportionate evidence. Use for production support, incidents, maintenance triage, or decommissioning. Excludes pre-release rollout planning (use deployment) and greenfield implementation.
---

# Operation, maintenance, and improvement

## Objective

Keep production systems safe, supportable, and recoverable through evidence-based operations, incident response, triage, and decommissioning.

## Activation conditions

- **Use when:** handling production support, incident response, maintenance triage, system retirement, or post-incident improvement.
- **Do NOT use when:** planning pre-release rollouts (use [deployment](../deployment/SKILL.md)) or building new features (use [implementation](../implementation/SKILL.md)).

Use for production support, incident response, maintenance, retirement, or process improvement. Reuse existing operational records rather than creating mandatory documents.

- **Operate:** Monitor user-visible health, capacity, dependencies, security events, and data integrity; tune alerts and escalation. Protect access and logs, maintain backups, and test restoration according to risk.
- **Incident response:** Triage by impact and urgency. Contain harm while preserving logs/timestamps with integrity and access controls. Investigate, eradicate root cause when safe, restore and verify service, communicate, and run post-incident learning.
- **Maintenance:** Assess requests for affected users, dependencies, security, data, urgency, and regression risk (corrective, adaptive, perfective, preventive). Route cross-cutting work through [quality-routing](../quality-routing/SKILL.md).
- **Retire:** Identify dependents and retained data, communicate, migrate/export, revoke access, decommission infrastructure, and verify deletion or retention per legal holds (including backups).
- **Improve:** Base improvements on observed outcomes (e.g., 5 Whys, Ishikawa, Pareto). Interpret operational metrics in context; informal gap analyses are not formal appraisals or certifications.
