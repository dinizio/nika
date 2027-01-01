---
name: mcp-configuration
description: Inspects, adds, and edits MCP server configuration for Pi and its MCP adapter. Use when configuring, migrating, diagnosing, or modifying MCP servers; excludes implementing MCP server software.
---

# MCP configuration

## Objective

Configure the requested server in the active MCP implementation without exposing credentials or changing unrelated servers.

## Activation conditions

- **Use when:** adding, editing, migrating, or troubleshooting an MCP server in Pi.
- **Do NOT use when:** implementing an MCP server or changing an unrelated client.

## Procedure

1. Identify the active MCP implementation and scope before editing. `pi mcp list` only uses the built-in implementation and does not load extensions. The adapter may use `~/.pi/agent/mcp-adapter.json`. Built-in configuration uses `~/.pi/agent/mcp.json` and trusted project `.pi/mcp.json`. Respect `PI_CODING_AGENT_DIR` and Pi's project trust.
2. Ask for the server's documented command and arguments or streamable HTTP URL, authentication method, and whether the configuration is personal or project-specific. Use the server's official instructions; do not invent endpoints or arguments.
3. Preserve existing entries and unknown fields. Use environment-variable references for secrets, never print credentials, and do not put personal credentials in a shared project file. Prefer OAuth where supported. Do not execute commands or connect to an untrusted server without approval.
4. For the built-in client, use `pi mcp add` or edit the appropriate `mcpServers` object. A local server uses `command` and `args`; an HTTP server uses `url` and, if necessary, `headers` with environment references. Inspect the installed Pi MCP documentation for version-specific options. For the adapter, consult its installed documentation and preserve its configuration format.
5. Validate JSON without displaying secret values. With permission, check connectivity using the active implementation's diagnostic command and report actual results. Reload or restart Pi as needed. Never describe a configured server as connected without a connection check.

Use Pi's built-in `/mcp` to inspect and manage configured servers. In Pi, an extension that registers `/mcp` replaces the built-in MCP support for the session. Do not register a replacement command unless it also provides MCP connectivity. Migrating from an adapter requires preserving the server configuration, checking authentication compatibility, and verifying connectivity; a copied entry alone does not establish a connection.
