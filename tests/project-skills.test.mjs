import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

for (const name of ["project-verification", "prevent-recurrence"]) {
  test(`${name} is a discoverable PECA skill with explicit safety boundaries`, async () => {
    const text = await readFile(new URL(`../harness/plugins/peca/skills/${name}/SKILL.md`, import.meta.url), "utf8");
    assert.match(text, new RegExp(`^---\\nname: ${name}\\n`));
    assert.match(text, /## Activation conditions/);
    assert.match(text, /Do NOT use when:/);
    assert.match(text, /active project/);
  });
}
