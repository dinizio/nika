# Pull Request management with GitHub CLI

Read this file when inspecting, creating, or updating a Pull Request. Use it after the task branch has been pushed.

## Authenticate and identify the repository

```bash
gh auth status
gh repo view --json nameWithOwner -q .nameWithOwner
```

If authentication fails, stop the PR operation and report the exact remediation. Do not fall back to another PR tool.

## Find the existing PR

Use the task branch as the head and inspect all states before creating anything:

```bash
branch=$(git branch --show-current)
gh pr list --state all --head "$branch" \
  --json number,url,state,baseRefName,headRefName
```

- One existing PR: reuse it; pushes update it automatically.
- No existing PR: create exactly one after a successful push.
- Multiple PRs: use the open PR whose head is the task branch; if still ambiguous, stop without creating another.
- A closed PR is still the existing PR for that branch; do not create a duplicate or reopen it unless explicitly requested.

## Create a PR

Use the selected base (`main` for a hotfix, `develop` for a feature) and generate the title from the change:

```bash
gh pr create \
  --base "$base" \
  --head "$branch" \
  --title "type(scope): concise change" \
  --body-file /tmp/pr-body.md
```

The body should contain only evidence-backed information: summary, affected paths, checks run, risks or limitations, and remaining work.

Write the pull request title and the pull request body, including its summary and every section, in English, even when the request or conversation is in another language.

## Update and inspect a PR

```bash
gh pr edit "$number" \
  --title "type(scope): updated change" \
  --body-file /tmp/pr-body.md

gh pr view "$number" --json number,url,state,baseRefName,headRefName,title
gh pr checks "$number"
```

Update the existing PR after later commits when its summary or verification changes. Never create a second PR for the same task branch. Do not approve, merge, close, or enable auto-merge; leave review and integration to the operator.
