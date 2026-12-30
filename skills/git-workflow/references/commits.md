# Commit creation

Read this file when grouping changes, staging files, or creating commits.

## Group changes

1. Inspect both staged and unstaged diffs.
2. Group one coherent, reviewable increment at a time.
3. Keep unrelated staged, unstaged, and untracked paths untouched.
4. Run proportionate checks before committing.

```bash
git status --short --branch
git diff
git diff --cached
git diff --check
```

## Stage only the increment

Use explicit paths; never use a blanket add when unrelated work is present.

```bash
git add -- path/to/file another/file
git diff --cached --check
git diff --cached --stat
git diff --cached
```

If a file contains unrelated hunks, stage selected hunks with `git add --patch <file>` and review the result again.

## Write and create the commit

Use an imperative Conventional Commit subject with the repository's existing scope convention:

```text
fix(cursor): keep global skills out of plugin
feat(api): add token refresh endpoint
chore(skill): reorganize Git workflow references
```

Create the commit automatically after the staged diff and checks are acceptable:

```bash
git commit -m "type(scope): concise imperative summary"
```

Write the commit subject and any commit body in English, even when the request or conversation is in another language.

Use a body only when the motivation, compatibility impact, or verification needs explanation. Do not put credentials or private data in a commit message.

## Commit cadence

Commit after each coherent increment that is ready to publish. Do not amend or rewrite a published commit; create a corrective commit instead. Push each completed commit using [`push.md`](push.md).
