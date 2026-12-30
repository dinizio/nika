# Project rules

Pi natively loads `AGENTS.md` from the agent directory, current directory and its ancestors. These context files do not require project trust. Use them for shared project instructions.

The `rules` plugin adds always-applied rules from `.pi/rules/` at the Git repository root, or the current directory outside a Git repository. The project must be trusted in Pi. Review the project before using `/trust` or `--approve`. If `.pi/rules/` is the only project resource, add a `.pi/settings.json` file containing `{}` to let Pi's standard trust flow detect the project.

Every `.md` file in `.pi/rules/`, including nested directories, is read on every prompt and injected as project instructions. For example:

```text
.pi/rules/
  engineering.md
  writing.md
```

`.mdc` files are supported only with `alwaysApply: true` and an optional single-line `description`:

```text
---
description: Test changes
alwaysApply: true
---
Run the applicable checks before reporting a change as complete.
```

Path globs, automatic relevance selection, manual rule mentions, YAML lists and other frontmatter are **not supported**. An unsupported `.mdc` file is an error, not an ignored rule. Use `/rules` to inspect loaded filenames or errors. The plugin blocks agent tool calls when loading fails or project trust is missing; it cannot block direct user shell commands or make a model obey a natural-language instruction. Use tests, types or permissions for mechanical enforcement. Rules never override higher-priority instructions.

When the rules and subagents plugins are both enabled, rules loaded by the parent are also passed to newly spawned subagents. A running subagent keeps the snapshot it received at creation; restart it after changing project rules. Subagent processes do not reload this plugin themselves.

Rule directories and files must not be symbolic links. Limits are 64 files, 16 KiB per file and 64 KiB total. Rules are re-read on each prompt. Do not store secrets in them: the text is sent to the selected model provider.
