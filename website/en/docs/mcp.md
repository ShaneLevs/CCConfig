---
title: MCP servers
---

# MCP servers

MCP (Model Context Protocol) lets an agent call external tools. AgentDeck manages MCP servers per app, and can also mirror one shared set into several local files.

## Per-app config

Apps that support MCP have their own MCP tab that reads and writes the real config file:

| App | MCP location |
|---|---|
| Claude Code | top-level `mcpServers` in `~/.claude.json` |
| OpenCode | the `mcp` section of `opencode.json` |
| Pi Agent | `~/.pi/agent/mcp.json`, read through `pi mcp list` |
| Grok Build | `[mcp_servers]` in `~/.grok/config.toml` |
| Cline | `cline_mcp_settings.json` |
| Command Code | `~/.commandcode/mcp.json` (user scope only) |

Add a server with the form or by writing JSON directly. The form offers two templates:

- **STDIO**: `command` + `args` + `env`, the agent spawns a child process.
- **HTTP**: `url` + `headers`, connecting to an already running service.

Unrecognized fields round-trip untouched, such as Cline's `autoApprove` or extra Grok options.

## Tool discovery

"View tools" on a server card connects and lists its tools: name, full name (`mcp__server__tool`), description and argument schema.

Tool names copy with one click, ready to paste into a prompt.

A few safety rules:

- Connections use the **saved** server config. The page passes only scope and server name; config is re-read from storage.
- Outbound connections are checked against the target address, rejecting cloud metadata, link-local and reserved ranges. Local and LAN MCP services pass normally.
- STDIO servers inherit only necessary environment variables plus their own declared `env`, never the full login shell environment.

Failures show an error summary in the drawer. Usual causes are a wrong command path, a missing package, or a port that is not listening.

## Shared MCP

**Shared config → MCP** keeps one cross-app master list.

### Master and local files

The master list holds every server. Each server has a global toggle and a **per-machine** enable list. Enabled servers are written to the local JSON files you tick:

- Presets: `~/.mcp.json`, `~/.config/mcp/mcp.json`, `~/.agents/mcp.json`, `~/.agents/mcp/mcp.json`.
- Custom paths: added only through "Select existing file" for authorization, `.json` only.
- Tick multiple locations at once; all of them hold identical content.

Many agents do not read `~/.mcp.json`. Tick the locations your actual agents use.

Only the `mcpServers` key is replaced; other top-level keys in the file are preserved.

### Toggling and syncing

- **Enable**: writes that server into every ticked location.
- **Disable**: removes it from every location, keeping the master copy.
- **Delete**: removes it from the master list and all local files.

"Refresh" first reclaims servers found in local files but missing from the master list (on first entry, "in a file" means enabled and "master only" means disabled), resolves name conflicts in favor of the master, then writes back everywhere.

Untick a location and save: servers written by AgentDeck are removed from that file. Entries from other sources stay.

### A typical setup

Keep a couple of everyday MCP servers in the master list, and tick `~/.mcp.json` plus the config file of an agent you actually run. Everything is available in every project, and one toggle turns it off globally.

## Read next

- [Skills and plugins](./skills)
- [Shared config](./common-config)
- [Supported apps](./agents)
