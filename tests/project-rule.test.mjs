import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const rulePath = join(root, ".agents", "rules", "measure-before-claiming-speedups.md");

test("the project rule that requires measured performance numbers exists in the repository", () => {
  assert.ok(existsSync(rulePath), `missing project rule: ${rulePath}`);
  const text = readFileSync(rulePath, "utf8").trim();
  assert.match(text, /evals\/perf\/bench\.mjs/);
  assert.match(text, /before-and-after numbers/);
});
