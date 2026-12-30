# Verification

The `verification` plugin exposes configured verifier commands as tools. Commands are declared in Nix under `harness.verifiers` and written to `~/.config/harness/verifiers.json`. Each verifier has a fixed command, fixed arguments and a timeout; the agent cannot change them.

## Tools

- `run_verifier`: run one configured verifier and report its real exit code.
- `learning_baseline`: record the outcome of a set of verifiers for a lesson in the active project.
- `learning_verify`: compare the current outcomes with a stored baseline. It reports `learned` only when the original failure is fixed, no regression fails, and fewer new cases fail.

## Parallel execution

A verifier declared with `parallel = true` runs concurrently with the other parallel verifiers of the same suite. Enable it only when the command is safe to run at the same time as the others and does not write shared state. Verifiers without the flag keep running one at a time, in the order they were listed.

```nix
harness.verifiers = {
  unit = {
    command = "/nix/store/…-unit-tests";
    parallel = true;
  };
  lint = {
    command = "/nix/store/…-linter";
    parallel = true;
  };
};
```

The concurrency limit defaults to 16 and can be lowered with `HARNESS_VERIFIER_CONCURRENCY`. Each verifier runs at most once per suite, so a verifier listed in several categories is executed once and its result is recorded for each of them.

## Limits

A passing check proves only the conditions it actually exercises. Verifiers run with the current working directory of the session and their output is truncated; a truncated or killed run counts as failed.
