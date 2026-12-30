# Safety and failure handling

Read this file during preflight and whenever a Git or GitHub operation may affect protected history, unrelated work, credentials, or recovery.

## Protected branches

Never edit, commit, push, reset, rebase, force-push, merge, or auto-merge `main` or `develop`. Before committing or pushing:

```bash
branch=$(git branch --show-current)
case "$branch" in
  main|develop) printf 'Protected branch: %s\n' "$branch" >&2; exit 1 ;;
esac
```

If the current branch is protected, create the required task branch using [`branches.md`](branches.md) before changing files.

## Preserve unrelated work

Inspect the worktree before every branch or commit operation:

```bash
git status --short --branch
git diff
git diff --cached
```

Do not stash, clean, reset, overwrite, or stage paths that are outside the current task. Leave unrelated changes in place and report them at completion.

## Authentication and credentials

Verify the tools before committing or pushing:

```bash
git remote get-url origin >/dev/null
gh auth status
gh repo view --json nameWithOwner -q .nameWithOwner
```

Do not print remote URLs that contain credentials, tokens, or private query parameters. Never change Git identity configuration.

## Fail closed

- Missing `git`, `gh`, remote, base ref, or authentication: stop the affected operation and report remediation.
- Ambiguous task branch or multiple PRs: do not guess and do not create duplicates.
- Failed checks: fix and rerun when safe; otherwise report the failed check without claiming success.
- Push rejection or divergent history: preserve local work and stop; never force-push or rewrite published history.
- Never use `gh pr merge`, `gh pr merge --auto`, or an equivalent merge command.

No confirmation is needed for ordinary authorized branch, commit, push, or PR operations. Safety failures are reported as blockers, not bypassed silently.
