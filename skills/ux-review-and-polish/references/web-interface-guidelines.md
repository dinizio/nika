# Web Interface Guidelines Review

Review UI files for compliance with Vercel's Web Interface Guidelines.

## Workflow

1. Fetch the latest guidelines from:
   `https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md`
2. Read the specified files (if no files or pattern are provided, ask the user which files to review).
3. Check all rules from the fetched guidelines against the target files.
4. Output findings in the terse `file:line` format specified by the guidelines.
