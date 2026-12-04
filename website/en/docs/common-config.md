---
title: Shared config
---

# Shared config

Shared config is not an agent. It is the layer every app shares: providers and models, the MCP master list, shared skills, the local gateway and subscription quota. It sits first in the switcher.

## Why a separate layer

Fifteen CLIs, fifteen config formats. Re-entering keys and models for each one is busywork, and easy to get wrong.

Shared config maintains that data once and dispatches it in each app's own shape. An app's own Config tab stays fully available; the split is:

- **Shared config**: the cross-app inventory and the dispatch entry point.
- **App config**: that app's real config file, read and written on disk.

## Six tabs

| Tab | Purpose | Docs |
|---|---|---|
| Config | Provider and model inventory, batch edit, import/export, dispatch | [Providers and models](./providers) |
| Gateway | Local HTTP endpoint, direct and mapping modes, gateway stats | [Local gateway](./gateway) |
| MCP | Cross-app MCP master list mirrored to local JSON | [MCP servers](./mcp) |
| Skill | Skills under `~/.agents/skills`, scene switching | [Skills and plugins](./skills) |
| Subscription | Third-party quota checks | [Usage and subscriptions](./usage) |
| Usage | Merged token usage across every agent | [Usage and subscriptions](./usage) |

## Dispatch entry points

Three places dispatch, each with different semantics:

| Entry | Writes | Semantics |
|---|---|---|
| Shared config → Config | Selected providers and models | Merge, other entries untouched |
| Shared config → Gateway | A virtual provider named `router` | Full rebuild |
| An app's Config tab | That app's own entries | Direct file read and write |

The available target agents follow the ticks and order in Settings → Agent display: hidden agents never appear as targets.

## Per-machine versus cross-device

Some of Shared config travels with uTools data sync; some stays local:

| Data | Crosses devices |
|---|---|
| Provider and model inventory | Yes, minus keys |
| Shared MCP master list | Yes, minus `env` and `headers` |
| Claude Code config sets | Yes, minus keys |
| Group order, custom env field names | Yes |
| MCP toggles and locations on this machine | No |
| Skill scenes, agent visibility, language, appearance | No |
| Gateway config and stats | No |
| Subscriptions and credentials | No |

Synced copies are scrubbed of every sensitive value: API keys, MCP `env` and `headers`, request headers, keys and extra fields inside Claude configs. When pulling from the cloud, an empty remote value never overwrites a local credential.

The practical effect: move to another machine and the provider and model inventory, URLs and model metadata come along; keys are filled in once on each machine.

## Read next

- [Providers and models](./providers)
- [Local gateway](./gateway)
- [Data and privacy](./data-and-privacy)
