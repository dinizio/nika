---
name: no-comments
description: Audits and eliminates unnecessary code comments, pushing teams to make code self-documenting or encode claimed constraints in types, tests, or lint rules. Use when cleaning up comments in a diff or file, reviewing AI-generated code for comment bloat, or removing obsolete narration. Excludes required public API doc comments, license headers, and verified external-constraint notes.
---

# No Comments

## Objective

Remove every comment that restates code, narrates steps, or hides a design flaw, keeping only comments backed by a constraint the code itself cannot express.

## Activation conditions

- **Use when:** reviewing diffs for comment noise, stripping AI-generated narration or decorative banners, or turning `do not remove` constraint comments into real types, tests, or lint checks.
- **Do NOT use when:** removing required public API doc comments (e.g., Go doc, Javadoc, JSDoc on exported APIs) or legal license headers.

## Core rules

1. **Delete obvious and narrated comments.** Remove line-by-line narration (`// validate input`), section banners (`// ====`), change logs (`// added fix`), and comments repeating the identifier name.
2. **Refactor instead of explaining.** If code needs a paragraph to be understood, rename the symbol or extract a clear helper function.
3. **Encode claimed constraints.** Turn `do not remove`, `must stay in order`, or `cannot be negative` comments into a type, runtime assertion, test, or lint rule: then delete the comment.
4. **Keep only provable external constraints.** A comment survives only when it documents a non-obvious external quirk, vendor/protocol bug, hardware limit, or legal requirement that code cannot enforce (cite the ticket or spec when known).
5. **Preserve required API docs.** Keep concise doc comments on exported public APIs where the language/linter expects them.
6. **Never leave unexplained suppressions.** Correctness or safety lint suppressions (`eslint-disable`, `@ts-ignore`, `//nolint`) must be fixed at the root cause or justified with concrete external proof.

## Audit workflow

1. Inspect the target files or git diff.
2. Classify each comment: **delete** (noise/narration/obsolete), **encode** (replace with type/test/lint then delete), or **keep** (verified external constraint or required public API doc).
3. Apply safe deletions and requested encodings in minimal root-cause edits.
4. Report deletions, encodings made, kept comments with their reason, and any constraint left open.
