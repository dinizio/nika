---
name: subagent-lifecycle
description: Manages delegated subagents with the Pi subagents plugin, including discovery, reuse, monitoring, resumption, and cleanup. Use when delegating follow-up work, inspecting subagent activity, or controlling saved subagent sessions. Excludes generic task handoffs and delegation on other platforms.
---

# Subagent lifecycle

## Objective

Reuse suitable subagents and control their work without losing context or misrepresenting their state.

## Activation conditions

- **Use when:** starting, inspecting, steering, resuming, or forgetting a subagent managed by this plugin.
- **Do NOT use when:** writing a generic handoff without this plugin; use agent-communication for the handoff itself.

## Workflow

1. Decide whether independent delegation materially helps or the user requested it. Do not delegate routine work only to use a tool.
2. Before spawning for related work, call `agent_status` without an ID. Compare the task, role, status, model, and known project context. Prefer an existing agent only if its context and permissions fit. Agents from other directories may appear in the shared registry; do not assume their context belongs to the current project.
3. For a running agent, use `send_agent` to steer it. For a completed agent still in its process, use `send_agent` for a follow-up. For a disconnected or failed agent with a saved session, use `resume_agent` with a new task. A starting agent may not accept another task yet. If no suitable agent exists, use `spawn_agent` with a self-contained brief.
4. Check the returned status. `wait_agent` waits at most 60 seconds and may return before completion; cancelling the wait does not stop the agent. Review the final report and verify material claims independently.
5. Use `/subagents` for the interactive list: arrows select, Enter opens live details, `r` asks for a follow-up, `s` stops while retaining a resumable record, and `d` asks before forgetting the selected agent. In detail, use arrows to scroll and End to follow the latest output. The main widget shows active agents only; completed agents remain in the panel.
6. Use `close_agent` only when the user or task calls for forgetting an agent. It stops the process and removes the registry entry but retains the Pi session file; the forgotten ID is no longer available through `resume_agent`. Do not delete saved sessions automatically.

## Constraints

- Shell-capable access requires interactive user approval. Role access can be overridden in configuration; do not assume a role is always read-only. The tools enforce approval based on configured access, and sandboxing is platform- and configuration-dependent.
- `send_agent` keeps the existing child model and in-memory conversation. `resume_agent` starts a new process using the saved session and the current parent model or role override.
- Session history and reports may not be fully shown after a restart. Shared registry updates and simultaneous resumes are not coordinated across parent processes. Do not assume a saved entry is inactive or safe to resume in parallel with another parent.
- On parent shutdown, the plugin stops its managed child processes and retains available session records for later resumption. Do not claim the process continues running.

Example: a reviewer finished a related review. Inspect its status, then send a focused follow-up to the same ID instead of spawning another reviewer. If it is disconnected and has a saved session, resume that ID instead.
