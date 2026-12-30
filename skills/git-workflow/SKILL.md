---
name: git-workflow
description: "Automates Git and GitHub workflows for software changes: selects protected hotfix or feature branches, creates commits, pushes coherent increments, and creates or updates one Pull Request with GitHub CLI. Use for branch, commit, push, or PR work; excludes merges, auto-merge, and direct changes to protected branches. Every Git artifact it writes (branch names, commit messages, pull request titles and bodies, and reports) is written in English."
---

# Git and GitHub workflow

## Objective

Deliver software changes autonomously on a task branch: select the correct branch, commit and push coherent increments, and keep one GitHub Pull Request current with `gh`.

## Activation conditions

- **Use when:** changing files, selecting or switching branches, committing, pushing, or creating or maintaining a Pull Request.
- **Do NOT use when:** the task is unrelated to Git/GitHub delivery, or the requested operation is a merge or auto-merge.

## Required rules

- From `main`, create `hotfix/<context-slug>`.
- From `develop`, create `feature/<context-slug>`.
- Generate the slug from the requested outcome and affected paths.
- Name every task branch with hyphen-separated (kebab-case) words, e.g. `hotfix/<action>-<target>` and `feature/<action>-<target>`; never use spaces, underscores, or camelCase inside the slug.
- Write every artifact in English: branch names, commit messages, pull request titles, pull request bodies and summaries, and the final report: even when the request or conversation is in another language.
- Commit and push coherent increments automatically; do not wait for confirmation.
- Use `gh` to inspect, create, and update Pull Requests.
- Reuse the existing PR for the task branch; never create duplicates.
- Never modify, push, merge, or auto-merge `main` or `develop`.
- Never force-push, expose credentials, discard unrelated work, or ask unnecessary confirmations.
- Review, approval, merge, and auto-merge remain the operator's responsibility.

## Execution flow

1. **Preflight:** inspect the worktree, branch, remotes, authentication, and protected-branch state. Read [`references/safety.md`](references/safety.md).
2. **Branch:** choose or create the task branch. Read [`references/branches.md`](references/branches.md) only for branch selection.
3. **Commit:** group and validate one coherent increment. Read [`references/commits.md`](references/commits.md) only while staging or committing.
4. **Push:** publish every completed increment and synchronize remote state. Read [`references/push.md`](references/push.md) before the first push and when a push fails.
5. **Pull Request:** find the branch's existing PR, or create exactly one, then update it as commits land. Read [`references/pull-requests.md`](references/pull-requests.md) for `gh` operations.
6. **Report:** recheck branch, worktree, push, PR URL/state, checks, untouched files, and unresolved limitations.

If a step fails, fix it and rerun the relevant check when safe. Otherwise stop that step with an evidence-based failure report; do not guess or bypass a guardrail.

## Progressive disclosure

Load only the reference needed for the current operation:

| Operation | Reference |
|---|---|
| Branch selection or creation | [`branches.md`](references/branches.md) |
| Staging or commit creation | [`commits.md`](references/commits.md) |
| Fetching or pushing | [`push.md`](references/push.md) |
| Creating, inspecting, or updating a PR | [`pull-requests.md`](references/pull-requests.md) |
| Any safety, authentication, or failure decision | [`safety.md`](references/safety.md) |

The references contain commands and details for one responsibility only. Do not load all of them unless the task spans all operations.

## External references

- [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/)
- [Git `switch`](https://git-scm.com/docs/git-switch)
- [Git `commit`](https://git-scm.com/docs/git-commit)
- [GitHub CLI pull requests](https://cli.github.com/manual/gh_pr)

## Related skills

- Stack guides whose code and tests are delivered through this workflow: [go](../go/SKILL.md), [java-spring](../java-spring/SKILL.md), [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [flutter](../flutter/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
- [http-api-design](../http-api-design/SKILL.md) and [data-design](../data-design/SKILL.md): coordinate breaking contract or migration changes in separate safe increments.
- Lifecycle: [implementation](../implementation/SKILL.md), [deployment](../deployment/SKILL.md).
