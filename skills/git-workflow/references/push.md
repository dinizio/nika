# Remote publication and synchronization

Read this file before the first push, after each committed increment, or when remote state differs.

## Before pushing

Confirm the current branch is a task branch and the intended commit is present:

```bash
branch=$(git branch --show-current)
git status --short --branch
git log -1 --oneline
```

Refresh remote-tracking refs without rewriting local history:

```bash
git fetch origin --prune
```

If the remote task branch has commits that are not local, stop and report the divergence. Do not force-push, reset, rebase, or silently discard commits.

## Publish increments

For the first publication:

```bash
git push --set-upstream origin "$branch"
```

For later commits:

```bash
git push origin "$branch"
```

Push automatically after each coherent committed increment. The branch must not be `main` or `develop`; enforce that guard before running `git push`.

## Handle failures

- Authentication failure: report the `gh auth status` or Git credential remediation needed; do not expose the token.
- Non-fast-forward rejection: inspect remote history and stop for an explicit resolution; do not force-push or rewrite published history.
- Missing remote or branch: report the exact missing ref and do not invent a remote.
- Network failure: preserve the local commit and retry only when safe; do not create a duplicate commit or PR.

A successful push updates the existing Pull Request for the branch. PR creation and updates belong to [`pull-requests.md`](pull-requests.md).
