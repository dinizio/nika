---
description: Review a change without modifying it
argument-hint: "[scope]"
---
Review ${@:-the current changes} against the intended behavior. Inspect the relevant code and tests. Look for reproducible bugs, regressions, security problems, and missing verification. Run focused, non-destructive checks when practical. Do not modify files.

Report actionable findings first with file and line references and the observed or testable failure. Separate verified findings from unverified risks. If there are no findings, say so and note what was not tested.
