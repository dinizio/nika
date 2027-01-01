import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

for (const name of ["memory", "verification", "peca", "ddd", "subagents", "rules", "web-search"]) {
  test(`${name} package uses its functional name`, async () => {
    const file = new URL(`../harness/plugins/${name}/package.json`, import.meta.url);
    const manifest = JSON.parse(await readFile(file, "utf8"));
    assert.equal(manifest.name, name);
    assert.ok(manifest.pi);
  });
}
