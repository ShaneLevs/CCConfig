---
title: Overview
---

# AgentDeck documentation

AgentDeck is one window for the providers, models, MCP servers, skills, plugins and token usage of fifteen AI coding CLIs. Switch provider in a click instead of hand-editing TOML, YAML and JSON.

It ships in two forms — a [uTools](https://u.tools/) plugin and a standalone desktop app for macOS and Windows. Both share the same business code and the same data directory.

## What it solves

Every CLI keeps its own config in its own directory, with its own format, field names and auth scheme. Changing a provider usually means editing three or four files, and remembering which field must not be lost.

AgentDeck keeps a shared provider and model inventory: fill it in once and dispatch it to any supported agent. It reads and writes the real config files per app, changing only the fields it understands. MCP servers, skills, plugins and usage analytics live in the same window.

## Feature map

| Feature | What it does | Docs |
|---|---|---|
| Provider and model inventory | Four API protocols, encrypted keys, batch edit, import/export, dispatch | [Providers and models](./providers) |
| Local gateway | OpenAI and Anthropic compatible endpoint on `127.0.0.1` with cross-protocol conversion | [Local gateway](./gateway) |
| MCP servers | Per-app config plus live tool discovery | [MCP servers](./mcp) |
| Skills and plugins | SkillHub, ModelScope, skills.sh installs; marketplace, plugin arrays, extensions | [Skills and plugins](./skills) |
| Usage analytics | Tokens, model distribution, contribution heatmap | [Usage and subscriptions](./usage) |
| Subscription quota | Open Design, OpenCode Go and Command Code quota checks | [Usage and subscriptions](./usage) |
| Shared config | Cross-agent inventory, shared MCP and skills, gateway, subscriptions | [Shared config](./common-config) |

## Supported apps

Fifteen in total: Claude Code, OpenCode, Pi Agent, omp, Reasonix, Codex, Kimi Code, MiniMax Code, Qoder, ZCode, Hermes, DSH, Grok Build, Cline and Command Code.

Each supports some subset of config, MCP, skills, plugins and usage. The full matrix is in [Supported apps](./agents).

## Two distributions

- **uTools plugin** — search for **AgentDeck** in the uTools plugin store, then open an app with a keyword.
- **Desktop app** — download the dmg or setup exe from [Releases](https://github.com/ShaneLevs/AgentDeck/releases). It opens on Shared config; switch apps from the left rail.

Both can be installed on the same machine and share the data in `~/.ccconfig/`. See [Install](./install) for details.

## Privacy stance

- Configs, keys and usage stay on your machine. Nothing is uploaded.
- API keys are encrypted locally; the key file is readable only by you.
- Subscription quota uses a site session cookie or an API key you paste, and only contacts that service's official domain.
- Turning the feature off stops browser cookie reads and quota API calls.

See [Data and privacy](./data-and-privacy) for the full picture.

## Read next

- [Quick start](./getting-started)
- [Supported apps](./agents)
- [FAQ](./faq)
