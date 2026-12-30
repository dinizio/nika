# Project rules

Pi natively loads `AGENTS.md` from the agent directory, current directory and its ancestors. These context files do not require project trust. Use them for shared project instructions.

The `rules` plugin loads rules from `.agents/rules/` at the Git repository root, or the current directory outside a Git repository. The project must be trusted in Pi. Review the project before using `/trust` or `--approve`. If `.agents/rules/` is the only project resource, add a `.pi/settings.json` file containing `{}` to let Pi's standard trust flow detect the project. Existing `.pi/rules/` files are not loaded; move them to `.agents/rules/` when upgrading. The `.agents/rules/` directory is a Nika convention and is not necessarily supported by other agents.

Every `.md` file in `.agents/rules/`, including nested directories, is always read and injected as project instructions. For example:

```text
.agents/rules/
  engineering.md
  writing.md
```

`.mdc` files support `alwaysApply`, `globs`, and `description` frontmatter:

```text
---
description: Frontend conventions
alwaysApply: false
globs: src/components/**/*.tsx
---
Use named exports and CSS Modules.
```

Rules with `globs` activate when Pi touches a matching project file or when the prompt mentions `@rule-name`. A `description` without `alwaysApply: true` or `globs` activates only when mentioned by `@rule-name`. YAML lists are supported for multiple globs. Unsupported frontmatter is an error, not an ignored rule. `/rules` shows active, always, glob and manual rules.

The `propose_project_rule` tool can create a new `.agents/rules/<name>.md` only after interactive approval in a trusted project. It never overwrites an existing rule. Use it for a correction that should persist in that project, not for speculative preferences. The plugin blocks agent tool calls when loading fails or project trust is missing; it cannot block direct user shell commands or make a model obey a natural-language instruction. Use tests, types or permissions for mechanical enforcement. Rules never override higher-priority instructions.

When the rules and subagents plugins are both enabled, rules loaded by the parent are also passed to newly spawned subagents. A running subagent keeps the snapshot it received at creation; restart it after changing project rules. Subagent processes do not reload this plugin themselves.

Rule directories and files must not be symbolic links. Limits are 64 files, 16 KiB per file and 64 KiB total. Rules are re-read on each prompt. Do not store secrets in them: the text is sent to the selected model provider.
