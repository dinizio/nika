import test from "node:test";
import assert from "node:assert/strict";
import registerWebSearch from "../harness/plugins/web-search/src/index.ts";
import { getProviderKind } from "../harness/plugins/web-search/src/providers/config.ts";

function codexToken() {
  const payload = Buffer.from(JSON.stringify({
    "https://api.openai.com/auth": { chatgpt_account_id: "acct_test" },
  })).toString("base64url");
  return `header.${payload}.signature`;
}

function responseStream(events) {
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

function registerTool() {
  const tools = new Map();
  registerWebSearch({
    registerTool: (tool) => tools.set(tool.name, tool),
  });
  return tools;
}

test("package registers only web_search and keeps its schema focused on a query", () => {
  const tools = registerTool();
  assert.deepEqual([...tools.keys()], ["web_search"]);
  assert.deepEqual(Object.keys(tools.get("web_search").parameters.properties), ["query"]);
});

test("OpenAI Codex uses its existing Pi authentication for native search and returns sources", async (t) => {
  const token = codexToken();
  const model = {
    id: "gpt-codex-test",
    provider: "openai-codex",
    api: "openai-codex-responses",
    baseUrl: "https://chatgpt.com/backend-api",
    headers: {},
  };
  const ctx = {
    model,
    modelRegistry: {
      async getApiKeyAndHeaders() {
        return { ok: true, apiKey: token, headers: {} };
      },
    },
  };

  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://chatgpt.com/backend-api/codex/responses");
    assert.equal(init.headers.authorization, `Bearer ${token}`);
    assert.equal(init.headers["chatgpt-account-id"], "acct_test");
    const request = JSON.parse(init.body);
    assert.deepEqual(request.tools, [{ type: "web_search" }]);
    assert.equal(request.input[0].content[0].text, "Search for Nika Pi");
    return responseStream([
      { type: "response.output_text.delta", delta: "Nika search answer." },
      {
        type: "response.done",
        response: {
          output: [
            {
              type: "web_search_call",
              id: "search-1",
              status: "completed",
              action: {
                type: "search",
                query: "Nika Pi",
                sources: [{ title: "Nika", url: "https://example.com/nika" }],
              },
            },
          ],
        },
      },
    ]);
  });

  const tool = registerTool().get("web_search");
  const result = await tool.execute("search-1", { query: "Search for Nika Pi" }, undefined, undefined, ctx);
  assert.equal(result.details.nativeSearchUsed, true);
  assert.match(result.content[0].text, /Nika search answer/);
  assert.match(result.content[0].text, /https:\/\/example\.com\/nika/);
});

test("unsupported models return an explicit error instead of falling back to another search service", async (t) => {
  const model = { id: "chat-model", provider: "custom", api: "openai-completions", baseUrl: "https://example.com/v1" };
  const ctx = { model, modelRegistry: { async getApiKeyAndHeaders() { assert.fail("unsupported models must not resolve credentials"); } } };
  t.mock.method(globalThis, "fetch", async () => assert.fail("unsupported models must not send a request"));

  const result = await registerTool().get("web_search").execute("search-2", { query: "test" }, undefined, undefined, ctx);
  assert.equal(result.details.error, "unsupported_model");
  assert.match(result.content[0].text, /no native web search/i);
});

test("provider detection recognizes the OpenAI Codex native search API", () => {
  assert.equal(getProviderKind({ provider: "openai-codex", api: "openai-codex-responses", baseUrl: "https://chatgpt.com/backend-api" }), "openai");
});
