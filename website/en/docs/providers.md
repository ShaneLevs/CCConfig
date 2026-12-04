---
title: Providers and models
---

# Providers and models

**Shared config → Config** holds the cross-agent provider and model inventory. Every app reads from it, so one edit reaches every agent you dispatch to.

## Providers

A provider carries a name, API key, base URL, API type, custom request headers, and its model list.

### API types

| Protocol | Typical use |
|---|---|
| OpenAI Chat Completions | Most aggregator gateways and vendor-compatible endpoints |
| OpenAI Responses | Services that expose the Responses API |
| Anthropic Messages | Claude endpoints and compatible gateways |
| Google Generative AI | Native Gemini endpoints |

The protocol decides what shape gets written into each agent. If a target agent cannot take a protocol, the UI hides it or tells you to route through the gateway.

### Adding a provider

- **Prefill from models.dev** — search the provider name; name, base URL and protocol arrive filled in, leaving only the key.
- **Manual** — fill every field yourself, useful for self-hosted or internal services.
- **Brand icons** — recognized providers show their logo; unrecognized ones fall back to initials.

Enter the service root as the base URL, such as `https://api.example.com`. On dispatch, AgentDeck appends or trims the endpoint path according to that agent's rules.

## Models

Each provider owns a model list. The model ID is required; everything else is optional:

| Field | Purpose |
|---|---|
| Display name | A readable name for the model |
| Context window / max output | Written to agents that understand them |
| Input / output modalities | Text, image, audio, video, PDF |
| Reasoning support and levels | Whether it reasons, which effort levels, default level |
| Capability flags | Streaming, tool calls, JSON schema, web search |
| Cost | Input and output price, display only |

Leaving the model ID field matches a bundled preset and fills the rest. Presets ship with each release; `npm run models:update` regenerates them.

"Batch add" handles dozens of models at once: filter by ID or name, use the header checkbox to select a column, and apply context window or max output to ticked rows. Duplicate IDs are skipped automatically.

## How API keys are stored

- Keys are stored locally, encrypted. Plaintext never reaches disk.
- The decryption key is generated per machine, readable only by you, and excluded from cross-device sync.
- Keys are masked in the UI and can be revealed on demand.
- On dispatch, keys are written into each agent's own config. Some formats require plaintext; check that directory's permissions if it matters to you.

## Dispatch to agents

Click "Dispatch to Agent", choose providers and models, then pick target agents.

- **Merge semantics**: only the selected providers and models are written. Other entries in the agent's config stay as they are.
- **Per-target results**: each agent reports success or failure separately; a partial failure does not roll back the successes.
- **Protocol checks**: entries that do not fit the target's protocol are rejected with a reason.

Codex writes Responses providers only. To use a Chat-protocol provider there, route it through the [local gateway](./gateway) first.

## Batch edit

On Claude Code's Config tab, configs sharing a key and base URL are grouped, and each group offers "Batch edit this group": change the URL and key for every config in that group at once. Handy when one account has several configs with different model combinations.

## Import and export

- **Export** produces a config string you can paste into another machine.
- **Import** merges by name: existing providers are skipped, new ones are added.

::: warning Exported strings contain plaintext API keys
The key is not encrypted inside that string. Do not share it, post it, or upload it anywhere. Move it only between machines you trust, and delete it after importing.
:::

On a name conflict the existing entry wins; import never overwrites what is already local. Exporting a backup first is a good habit.

## Connection test

Each provider card has "Test connection": one minimal request per model, with the time to first token shown on success. Batches run three at a time to stay clear of rate limits.

Failures show a short error. Common causes are an invalid key, a base URL missing the version segment, a nonexistent model ID, or a model that does not support the selected protocol.

## Read next

- [Local gateway](./gateway)
- [Shared config](./common-config)
- [Supported apps](./agents)
