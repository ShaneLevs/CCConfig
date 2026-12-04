---
title: Overview
---

# AgentDeck documentation

AgentDeck edits the config for fifteen AI coding CLIs in one window: providers, models, MCP servers, skills, plugins, and token usage. Change a provider with a click instead of hand-editing TOML, YAML or JSON.

It ships as a [uTools](https://u.tools/) plugin and as a desktop app for macOS and Windows. Both share the same code and the same data directory.

## What it solves

Every CLI keeps its config in its own directory, with its own format, field names and auth. Changing a provider usually means editing three or four files and remembering which field must not be lost.

AgentDeck does three things:

- Keeps one shared provider and model list, filled in once and dispatched to any supported agent.
- Reads and writes the real config files per app, changing only the fields it understands and writing the rest back as they were.
- Puts MCP servers, skills, plugins and usage in the same window.

## Feature map

| Feature | What it does | Docs |
|---|---|---|
| Providers and models | Four protocols, encrypted keys, batch edits, import/export, dispatch to several apps | [Providers and models](./providers) |
| Local gateway | OpenAI and Anthropic compatible endpoint on `127.0.0.1`, converted across protocols | [Local gateway](./gateway) |
| MCP servers | Server config per app, with a live tool list | [MCP servers](./mcp) |
| Skills and plugins | Installs from SkillHub, ModelScope and skills.sh; marketplace, plugin arrays, extensions | [Skills and plugins](./skills) |
| Usage | Tokens, model distribution, contribution heatmap | [Usage and subscriptions](./usage) |
| Subscription quota | Open Design, OpenCode Go and Command Code quota checks | [Usage and subscriptions](./usage) |
| Shared config | Cross-agent inventory, shared MCP and skills, gateway, subscriptions | [Shared config](./common-config) |

## Supported apps

Fifteen in total: Claude Code, OpenCode, Pi Agent, omp, Reasonix, Codex, Kimi Code, MiniMax Code, Qoder, ZCode, Hermes, DSH, Grok Build, Cline and Command Code.

Each supports some subset of config, MCP, skills, plugins and usage. The full table is in [Supported apps](./agents).

## Two installs

- **uTools plugin** — search for **AgentDeck** in the uTools plugin store, then open it with a keyword.
- **Desktop app** — download the dmg or setup exe from [Releases](https://github.com/ShaneLevs/AgentDeck/releases). It opens on Shared config; switch apps from the left rail.

Both can sit on the same machine and share the data in `~/.ccconfig/`. See [Install](./install) for details.

## Privacy

- Config, keys and usage stay on this machine. Nothing is uploaded.
- API keys are encrypted on disk; the key file is readable only by your account.
- Subscription quota uses a site session cookie or an API key you paste, and only contacts that service's official domain.
- Turning the feature off stops browser cookie reads and quota API calls.

See [Data and privacy](./data-and-privacy) for the full picture.

## Read next

- [Quick start](./getting-started)
- [Supported apps](./agents)
- [FAQ](./faq)
