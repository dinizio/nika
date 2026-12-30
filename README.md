# Nika

A personal Pi harness configured with Nix and Home Manager. Based on [airi](https://github.com/09641061/airi), revision `749804cf5423a8261e1c4c12b012923db29fe18a`.

## What is included

- `packages/pi/`: the official Pi binary and update script, currently for x86_64-linux.
- `modules/home.nix`: Home Manager settings, package declarations, and shared skills.
- `harness/memory/`: personal preferences and an on-demand review prompt.
- `harness/agents/`: the Pi subagent controller, role profiles, rules, and lifecycle hook.
- `harness/verification/`: fixed, explicitly configured verifier commands.
- `harness/plugins/peca/`: the Pi adaptation of airi's PECA policy and lifecycle skills.
- `harness/plugins/ddd/`: a Pi package containing airi's DDD skill and references.
- `skills/`: general-purpose skills kept with the harness. Stack-specific and UI/design skills are maintained separately and are not installed by this flake.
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

After activating Home Manager, start Pi. At the end of a successful run, PECA schedules one additional model turn to review the task, evidence and user feedback. For project-specific errors, PECA asks the agent to investigate and, within authorized scope, add an appropriate fix and preventive check in the active project. Project knowledge belongs in that project's tests, types, architecture, linters, `AGENTS.md`, or `.agents/skills/`, not in Nika. Existing project conventions and trust boundaries still apply. Do not commit or push without authorization.

For cross-project personal preferences, the model may call `nika_propose_memory`. It shows the proposed preference and evidence, and saves it only after confirmation. In non-interactive mode nothing is saved. The model may fail to identify a useful lesson; its review is not independent proof.

The review requires at least one extra model request, with associated latency and provider cost; tool calls can add more. The interactive interface may show the original answer and then the review's final answer. In print mode Pi emits the final answer, so PECA instructs the review to preserve the original answer's substance; this remains model-dependent. Aborted and failed runs do not initiate a review. Existing review handlers can affect continuation behavior.

You can also manage memories explicitly:

```text
/remember global Respond in English
/memories
/forget global FULL-ID
/review current changes
```

Personal preferences are stored as JSON files under `${XDG_STATE_HOME:-~/.local/state}/nika/memory/global`, outside the Nix store. Project-specific JSON memories from earlier versions remain readable and deletable with `/memories` and `/forget project FULL-ID`; Nika no longer creates new ones. They are not automatically migrated or deleted. Their legacy scope uses the exact working directory. Selected memories are sent to the model provider: do not save secrets or sensitive data. Up to 20 are selected using stored priority and lexical overlap with the prompt. This ranking is not evidence that a preference is correct. Saved preferences do not override higher-priority instructions.

For a local test, load both extensions explicitly:

```sh
pi -e ./harness/memory/extensions/memory.js -e ./harness/plugins/peca/extensions/peca.js \
  --skill ./harness/plugins/peca/skills --skill ./harness/plugins/ddd/skills \
  --prompt-template ./harness/memory/prompts
node --test tests/*.test.mjs
```

`/review` is an on-demand, read-only prompt template, not a subagent. PECA's automatic check reviews the current agent run; `/review` lets you request a focused review of a chosen scope. PECA applies to any topic, including research, writing, communication, personal preferences and software; lessons from subagents can inform the parent's review.

## Delegation

Ask Pi to use a coordinator, analyst, architect, designer, developer, explorer, researcher, tester, reviewer, planner or implementer. `nika_spawn_agent` starts a separate Pi RPC process with the selected role's instructions and a self-contained brief. The tool returns an ID while the child runs. `nika_agent_status`, `nika_wait_agent`, `nika_send_agent` and `nika_close_agent` inspect, wait, steer a running agent or send a follow-up to a completed one, and close it. Up to four agents can run concurrently. The child uses the parent's current model and credentials and runs in the same working directory. The parent receives the child's final report and remains responsible for checking and integrating it. Children do not automatically receive the conversation or the parent's memory: the parent must include relevant context in the brief.

- Coordinator, analyst, architect, designer, explorer, planner and reviewer get `read`, `grep`, `find` and `ls` tools; they cannot execute shell commands or edit through Pi's registered tools.
- Developer and implementer also get shell and file-editing tools. Tester and researcher get shell access. Every shell-capable role requires interactive approval and cannot run in non-interactive mode. Researcher has no built-in web or MCP extension, so external research depends on available tools and access.
- Subagents share your operating-system permissions and are **not sandboxed**. Read-only tool selection is not a security boundary: readable files, configured instructions and skills can expose private data. Only delegate trusted tasks and review changes.
- Child runs disable extensions and MCP to avoid recursive delegation and unapproved connectors. Consequently, providers registered only by an extension are unavailable to children; use a provider available through Pi's native configuration. Each turn has a three-minute timeout and bounded output. The parent closes children at session shutdown or reload; child conversations are in memory only and cannot be resumed after that. A `pi` executable must be available on `PATH`. Separate model calls may incur additional cost.

The `harness/agents` package groups agent profiles, rules and their Pi extension/hook. PECA and DDD are separate packages. Home Manager enables all three by default; disable individual packages as needed:

```nix
nika.plugins.team.enable = false;
nika.plugins.peca.enable = false;
nika.plugins.ddd.enable = false;
```

The package's rules and hooks are implemented by its Pi extension. For personal preference proposals, PECA can record expected/observed outcomes, possible causes and reported checks. These are model-reported; approval does not prove a preference correct. Duplicate detection cannot itself prove an error recurred. A general manifest for arbitrary plugin-provided MCP servers and hooks and fully Nix-built external extensions remain future work.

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
