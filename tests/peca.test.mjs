import test from "node:test";
import assert from "node:assert/strict";
import peca from "../harness/plugins/peca/extensions/peca.js";

test("PECA supplies the lifecycle and evidence-based learning policy", async () => {
  const handlers = {};
  peca({ on: (name, handler) => { handlers[name] = handler; } });
  const event = { systemPromptOptions: { sections: {} } };
  await handlers.before_agent_start(event);
  assert.match(event.systemPromptOptions.sections.nika_peca, /Plan, Execute, Check, Adjust/);
  assert.match(event.systemPromptOptions.sections.nika_peca, /nika_propose_memory/);
  assert.match(event.systemPromptOptions.sections.nika_peca, /User approval is required/);
  assert.match(event.systemPromptOptions.sections.nika_peca, /Project knowledge belongs in the project being worked on/);
  assert.match(event.systemPromptOptions.sections.nika_peca, /Do not create Git commits or push unless/);
});

test("PECA schedules exactly one review per successful run and resets", async () => {
  const handlers = {};
  peca({ on: (name, handler) => { handlers[name] = handler; } });
  const start = { systemPromptOptions: { sections: {} } };
  const boundary = { entries: [{ type: "custom", customType: "other" }] };
  await handlers.before_agent_start(start);
  assert.equal(await handlers.agent_before_settle(boundary), undefined);
  await handlers.agent_end({ messages: [{ role: "assistant", stopReason: "stop" }] });
  const result = await handlers.agent_before_settle(boundary);
  assert.equal(result.continue, true);
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[1].customType, "nika-peca-review");
  assert.match(result.entries[1].content, /nika_propose_memory/);
  assert.match(result.entries[1].content, /current project/);
  assert.match(result.entries[1].content, /Do not commit or push without authorization/);
  assert.equal(await handlers.agent_before_settle(boundary), undefined);
  await handlers.agent_settled();
  await handlers.before_agent_start(start);
  await handlers.agent_end({ messages: [{ role: "assistant", stopReason: "error" }] });
  assert.equal(await handlers.agent_before_settle(boundary), undefined);
  await handlers.agent_settled();
  await handlers.before_agent_start(start);
  await handlers.agent_end({ messages: [{ role: "assistant", stopReason: "aborted" }] });
  assert.equal(await handlers.agent_before_settle(boundary), undefined);
});
