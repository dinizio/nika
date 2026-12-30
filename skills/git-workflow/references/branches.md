# Branch selection and creation

Read this file when selecting, naming, creating, or reusing a task branch.

## Select the base

| Current branch | Ordinary task branch | Base |
|---|---|---|
| `main` | `hotfix/<slug>` | `main` |
| `develop` | `feature/<slug>` | `develop` |
| Existing task branch | Continue on the same branch | Its existing PR base, otherwise its recorded base |

An explicitly requested release may use `release/<version>` from `develop`. Do not create a new branch when the current task branch already matches the work.

## Generate the name

Derive the slug from the request and affected paths:

1. Use an action plus target, such as `update-cursor-plugin` or `fix-api-timeout`.
2. Convert to lowercase.
3. Replace runs of non-alphanumeric characters with one hyphen.
4. Remove leading and trailing hyphens.
5. Keep it concise and avoid dates or issue numbers unless they identify the task.

The name is hyphen-separated (kebab-case): the slug uses only lowercase `a-z`, digits `0-9`, and single hyphens between words. Never use spaces, underscores, camelCase, or any other separator.

Derive the slug in English: translate the requested outcome into English when the request is in another language.

Examples:

```text
main    + update release binary  -> hotfix/update-release-binary
develop + add auth endpoint      -> feature/add-auth-endpoint
```

## Reuse or create

1. Check local and remote branches for the generated name.
2. Reuse an existing branch only when its changes belong to the current task.
3. If an unrelated branch already uses the name, append `-2`, `-3`, and so on.
4. Create from the selected base without checking out or moving the protected base branch.

```bash
base=main                         # or develop
branch=hotfix/update-release-binary

git switch -c "$branch" "$base"
# If only the remote-tracking ref exists:
git switch -c "$branch" "origin/$base"
```

Validate the name before creating the branch; a name that fails the check must be corrected first:

```bash
printf '%s\n' "$branch" | grep -Eq '^(hotfix|feature)/[a-z0-9]+(-[a-z0-9]+)*$'
```

An explicitly requested `release/<version>` keeps its version string instead of a kebab-case slug, so it is outside this check.

When continuing a task branch, inspect its open PR first and preserve that PR's base. If the base cannot be determined safely, stop and report the ambiguity rather than creating a second branch.
