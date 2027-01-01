# Web search

This local Pi package registers one tool, `web_search`, and exposes cited answers and source links from the current model's native search API. It does not start a browser or an MCP server.

No separate search API key or configuration file is required. The tool uses the authentication already configured in Pi, including the existing OpenAI Codex sign-in. It reports an error when the selected provider does not support native web search; it does not silently switch models or send the query to another search service.

The source is vendored from [`ttttmr/pi-web-search`](https://github.com/ttttmr/pi-web-search), version 2.0.0, commit `a891147a796dd593a1b44827fbda755f220df614`, with its exposed tools narrowed to `web_search` for this package. The upstream package declares the MIT license; see [LICENSE](./LICENSE).
