---
name: requirements
description: Elicits and refines verifiable business, stakeholder, functional, quality, and security requirements with acceptance criteria and proportionate traceability. Use for roadmap-to-task requirements, workflows, business rules, and change analysis. Excludes academic UPC formatting (use agile-requirements-upc) and architecture/code implementation.
---

# Requirements and business analysis

## Objective

Produce clear, verifiable, risk-proportionate requirements and acceptance criteria traceable to design and testing.

## Activation conditions

- **Use when:** eliciting or refining industrial business, functional, quality, or security requirements, acceptance criteria, or change impact.
- **Do NOT use when:** producing formal UPC academic artifacts (3 Cs/INVEST/strict Gherkin/A-R-O/ISO 25010/SEI).

Turn an opportunity into shared, testable needs at the level appropriate to the decision (roadmap, feature, or task). Iterate with design and delivery; a complete upfront specification is not required.

1. **Context & scope:** Identify problem, desired outcome, stakeholders, scope/exclusions, dependencies, assumptions, constraints, and binding legal/privacy/accessibility obligations. Record open questions and owners in existing tracking.
2. **Functional behavior:** Elicit business rules, inputs, outputs, exceptions, handoffs, and failure/recovery paths. Use a short sequence or decision table only when it clarifies branching or responsibility.
3. **Quality needs:** Specify measurable or observable conditions (performance under stated workload, availability, recoverability, usability, accessibility, maintainability) and verification method; negotiate targets rather than inventing them.
4. **Security & privacy:** Identify assets, sensitive data, trust boundaries, misuse, and CIA impacts. Derive observable requirements for auth, validation, audit, retention, and recovery; a written requirement is not proof of effectiveness.
5. **Acceptance & traceability:** Define testable acceptance criteria (including negative and boundary cases), distinguish business rules from implementation choices, and link consequential needs to design and verification proportionate to risk. Handoff to [design](../design/SKILL.md).
