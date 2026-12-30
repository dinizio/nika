# Nika

A personal Pi harness configured with Nix and Home Manager. Based on [airi](https://github.com/09641061/airi), revision `749804cf5423a8261e1c4c12b012923db29fe18a`.

## What is included

- `packages/pi/`: the official Pi binary and update script, currently for x86_64-linux.
- `pi/home.nix`: Home Manager settings, package declarations, and shared skills.
- `core/memory/`: a Pi package with persistent memory and an on-demand review prompt.
- `core/agents/`: the Pi subagent controller, role profiles, rules, and lifecycle hook.
- `core/verification/`: fixed, explicitly configured independent verifier commands.
- `plugins/peca/`: a Pi adaptation of airi's PECA policy and lifecycle skills.
- `plugins/ddd/`: a Pi package containing airi's DDD skill and references.
- `skills/`: other English skills from airi, except its Herdr-specific skill.
- `tests/`: automated memory and extension tests.

The original PECA and DDD plugins target Herdr. Nika adapts their policy and skills to Pi; it does not run Herdr plugin actions. PECA's Pi lifecycle hook schedules one model-driven review after each successful agent run, before the session settles. The review examines the work and may propose an evidence-based lesson. The hook schedules the review but cannot guarantee the model follows its instructions or that the review is correct. It does not train or update model weights.

## Build and install

```sh
nix build .#pi-coding-agent
./result/bin/pi --version
```

Add Nika as a flake input and import its Home Manager module:

```nix
inputs.nika.url = "github:YOUR-USER/nika";

# In your user's Home Manager modules:
imports = [ inputs.nika.homeManagerModules.default ];
```

Adjust the URL and pass `inputs` to your modules according to your configuration. While unpublished, use `path:/absolute/path/to/nika`. Review conflicts with existing `~/.pi/agent/settings.json` and skill files before activating Home Manager. Credentials are not managed by Nika. Bun must be available on `PATH`.

Pi packages from npm are version-pinned but installed by Pi with Bun at runtime, not built by Nix. They require network access and do not have the same reproducibility or offline guarantees as the Nix-built binary. Review extension code before enabling it.

## PECA and memory

After activating Home Manager, start Pi. At the end of a successful run, PECA schedules one additional model turn to review the task, evidence and any user feedback. The model may call `nika_propose_memory` for a useful lesson. The proposal shows scope, lesson, and evidence; it is saved only after your confirmation. Existing same-scope lessons with matching text are deduplicated after whitespace and case normalization. In non-interactive mode no lesson is saved. A proposal is not guaranteed for every task.

The review requires at least one extra model request, with associated latency and provider cost; tool calls can add more. The interactive interface may show the original answer and then the review's final answer. In print mode Pi emits the final answer, so PECA instructs the review to preserve the original answer's substance; this remains model-dependent. Aborted and failed runs do not initiate a review. Existing review handlers can affect continuation behavior.

You can also manage memories explicitly:

```text
/remember global Respond in English
/remember project Run tests before finishing
/memories
/forget project FULL-ID
/review current changes
```

Memories are stored under `${XDG_STATE_HOME:-~/.local/state}/nika/memory`, outside the Nix store, and persist across sessions. Project scope uses the exact current working directory, not the Git root. Selected memories are sent to the model provider: do not save secrets or sensitive data. Up to 20 memories are selected using a simple automatic score: stored priority (1–5, default 3) plus up to five matching words from the current prompt, with date as a tie-breaker. This lexical ranking is not evidence that a lesson is correct. Saved preferences do not override higher-priority instructions.

For a local test, load both extensions explicitly:

```sh
pi -e ./core/memory/extensions/memory.js -e ./plugins/peca/extensions/peca.js \
  --skill ./plugins/peca/skills --skill ./plugins/ddd/skills \
  --prompt-template ./core/memory/prompts
node --test tests/*.test.mjs
```

`/review` is an on-demand, read-only prompt template, not a subagent. PECA's automatic check reviews the current agent run; `/review` lets you request a focused review of a chosen scope. PECA applies to any topic, including research, writing, communication, personal preferences and software; lessons from subagents can inform the parent's review.

## Delegation

Ask Pi to use a coordinator, analyst, architect, designer, developer, explorer, researcher, tester, reviewer, planner or implementer. `nika_spawn_agent` starts a separate Pi RPC process with the selected role's instructions and a self-contained brief. The tool returns an ID while the child runs. `nika_agent_status`, `nika_wait_agent`, `nika_send_agent` and `nika_close_agent` inspect, wait, steer a running agent or send a follow-up to a completed one, and close it. Up to four agents can run concurrently. The child uses the parent's current model and credentials and runs in the same working directory. The parent receives the child's final report and remains responsible for checking and integrating it. Children do not automatically receive the conversation or the parent's memory: the parent must include relevant context in the brief.

- Coordinator, analyst, architect, designer, explorer, planner and reviewer get `read`, `grep`, `find` and `ls` tools; they cannot execute shell commands or edit through Pi's registered tools.
- Developer and implementer also get shell and file-editing tools. Tester and researcher get shell access. Every shell-capable role requires interactive approval and cannot run in non-interactive mode. Researcher has no built-in web or MCP extension, so external research depends on available tools and access.
- Subagents share your operating-system permissions and are **not sandboxed**. Read-only tool selection is not a security boundary: readable files, configured instructions and skills can expose private data. Only delegate trusted tasks and review changes.
- Child runs disable extensions and MCP to avoid recursive delegation and unapproved connectors. Consequently, providers registered only by an extension are unavailable to children; use a provider available through Pi's native configuration. Each turn has a three-minute timeout and bounded output. The parent closes children at session shutdown or reload; child conversations are in memory only and cannot be resumed after that. A `pi` executable must be available on `PATH`. Separate model calls may incur additional cost.

The `core/agents` package groups agent profiles, rules and their Pi extension/hook. PECA and DDD are separate packages. Home Manager enables all three by default; disable individual packages as needed:

```nix
nika.plugins.team.enable = false;
nika.plugins.peca.enable = false;
nika.plugins.ddd.enable = false;
```

The package's rules and hooks are implemented by its Pi extension. PECA records expected/observed outcomes, possible causes and reported checks when provided. These are model-reported; approval does not prove a lesson correct. Duplicate detection can prompt investigation but cannot itself prove an error recurred. A general manifest for arbitrary plugin-provided MCP servers and hooks and fully Nix-built external extensions remain future work.

## Independent verifiers

Configure fixed, explicitly trusted commands in Home Manager. The command must be a Nix store path; arguments and timeout are fixed by the configuration, not the model:

```nix
nika.verifiers.project-tests = {
  command = "${pkgs.nodejs}/bin/node";
  args = [ "--test" "tests/example.test.mjs" ];
  timeout = 30;
};
```

Pi exposes `nika_run_verifier` only when at least one verifier is configured. PECA is instructed to run an applicable configured verifier. Commands run with your user permissions in the current working directory, not in a sandbox. Only configure commands you trust. A successful check establishes only the cases it runs; Nika does not yet automatically generate held-out cases or compare pre- and post-learning regression scores.

The global writing rule asks the agent to apply the `unslop` skill to prose when relevant, while preserving quotations, required wording, and genre constraints. It does not force prose editing onto unrelated tasks.

## Update

From the repository root, with `gh` and Nix on `PATH`:

```sh
nix run .#update-pi
nix flake update
nix flake check
nix build .#pi-coding-agent
```

The updater queries the latest Pi release and changes its version and hash. Review and test the changes before activation. `nix flake update` updates inputs, not the separately pinned Pi release.
