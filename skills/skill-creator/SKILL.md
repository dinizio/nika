---
name: skill-creator
description: Create, organize, update, and validate Agent Skills under the Agent Skills specification. Use when defining a new skill, grouping related capabilities, preventing skill conflicts, or updating an existing skill without losing functionality. Excludes repository-specific AGENTS.md files and one-off task prompts.
---

# Skill Creator

## Objective

Author portable, capability-driven skills with clear activation boundaries, concrete instructions, and zero over-engineering.

## Activation conditions

- **Use when:** creating a new skill, refactoring or consolidating existing skills, resolving triggering conflicts, or validating `SKILL.md` structure.
- **Do NOT use when:** writing repository-specific `AGENTS.md` files or non-reusable task prompts.

## Core rules

1. **Name and describe by capability.**
   - Set `name` in YAML frontmatter to lowercase `a-z`, `0-9`, and `-` (max 64 characters; no leading, trailing, or consecutive hyphens), matching the parent directory name.
   - Name the skill after its capability (`data-modeling`, `api-design`), never after a product, vendor, or technology.
   - Write `description` in third person, plain text (max 1,024 characters), stating **what** the skill does, **when** to trigger it (concrete verbs, nouns, and scenarios), and **what** it excludes.
2. **Establish purpose and activation conditions.**
   - State one verifiable objective under `## Objective`.
   - Define `Use when:` and `Do NOT use when:` under `## Activation conditions` to remove routing ambiguity.
   - Include only instructions the agent cannot reliably infer without the skill.
3. **Organize instructions by functionality and responsibility.**
   - Open with non-negotiable constraints and core rules using direct action verbs.
   - Order execution steps sequentially when order matters; use concise rules when order is flexible.
   - Provide one concrete example instead of explanatory paragraphs.
   - Scale length to task complexity; set no arbitrary line limits or filler sections.
4. **Incorporate references, scripts, and assets only when required.**
   - Start with `SKILL.md` alone.
   - Add `references/` (one level deep, linked via relative paths) only for large specifications, schemas, or tool-specific variants that would bloat context if always loaded.
   - Add `scripts/` only for deterministic, repeatable operations where executing code is more reliable than generating it.
   - Add `assets/` only for reusable templates or boilerplate files required in outputs.
   - Omit repository files (`README`, `CHANGELOG`, `LICENSE`, installers) and unlinked files.
5. **Group related capabilities.**
   - Consolidate skills that share the same purpose into one capability skill.
   - Place tool- or stack-specific rules inside conditional `references/` files rather than creating one skill per tool.
   - Split a skill only when it combines independent responsibilities with distinct triggers.
6. **Avoid duplication and conflicts.**
   - Inspect existing skills before creating a new one to prevent overlapping triggers or duplicate directory names.
   - Keep instructions in a single location; never repeat `references/` content inside `SKILL.md`.
   - Ensure `description` boundaries clearly separate adjacent skills.

## Workflow: Create, Update, and Validate

1. **Create:** Identify the real task gap, check existing skills for overlap, draft `name` and `description`, write `SKILL.md` with action verbs, and add `references/` or `scripts/` only if needed.
2. **Update:** Inventory all technical rules, guardrails, and references before editing; remove redundancy and obsolete links while preserving every technical capability and constraint.
3. **Validate:**
   - Confirm valid YAML frontmatter, `name == directory`, and zero duplicate skill names.
   - Verify all relative links resolve to existing files.
   - Test activation with natural prompts that do not mention the skill name, and refine `description` if it under- or over-triggers.
   - Run a real task and remove any instruction that adds noise or duplicates default agent behavior.
