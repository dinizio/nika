# Nika

A personal, Nix-managed [Pi](https://github.com/lukasl-dev/pi.nix) coding harness.

## Layout

| Path | Purpose |
| --- | --- |
| `harness/plugins/` | Pi packages: extensions, skills and prompts. |
| `skills/` | Global personal skills, installed to `~/.agents/skills/`. |
| `modules/home.nix` | Home Manager module that wires the harness into Pi. |
| `packages/pi/` | Pinned Pi release. |
| `evals/` | Evaluation and performance harnesses. |
| `tests/` | Node test suite. |

## Where harness resources live

Pi reads project resources from two different roots, and the difference is a trust boundary, not a style choice.

- `~/.agents/skills/` holds global skills. It is the location in the Agent Skills specification, so the same files work in any client that follows it. Pi discovers it in addition to `~/.pi/agent/skills/`.
- `.agents/skills/` in a project holds project skills, discovered from the working directory up to the repository root. Pi requires project trust before loading it.
- `.pi/` holds Pi-specific configuration: `settings.json`, `mcp.json`, extensions, prompt templates and themes. These have no portable equivalent, so they stay under `.pi/`.
- `AGENTS.md` holds shared project instructions. Pi loads it from the agent directory, the working directory and its ancestors, without project trust.

Personal skills belong in `skills/` and are installed to `~/.agents/skills/`. Harness plugins ship their own skills inside their package directory, so Pi loads them through the package.

## Web access

Pi installs `pi-web-access@0.48.0` from npm on startup using the Nix-provided Bun executable. The first install requires registry access; Pi can use the installed package offline afterward. Configure search providers and credentials in `pi-web-access` as needed.

## Development

```bash
node --test tests/*.test.mjs
nix flake check
node evals/perf/bench.mjs
```

`evals/perf/bench.mjs` measures the harness hot paths. Use it before and after any performance change and report the measured numbers.
