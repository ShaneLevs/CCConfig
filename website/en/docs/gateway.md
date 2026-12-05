---
title: Local gateway
---

# Local gateway

The gateway exposes selected providers and models as a local HTTP endpoint that any agent can call over OpenAI or Anthropic protocols. Changing upstream means editing the gateway; the agent config never moves.

Open it under **Shared config → Gateway**.

## Basics

- Default address `http://127.0.0.1:17877`; the port is configurable (1–65535).
- It binds the loopback interface only, so other machines on your network cannot reach it.
- It follows the app lifecycle. The desktop app keeps serving after the window closes; the uTools plugin stops when uTools quits.
- The desktop and uTools builds can run at the same time on different ports with separate settings.

If the port is busy at startup, the gateway retries with growing backoff for about nine seconds, covering the window where an old process from a previous version is still shutting down. A port held by another program for good reports "port in use" — pick another.

## Endpoints

| Method and path | Purpose |
|---|---|
| `POST /v1/messages` | Anthropic Messages inbound |
| `POST /v1/chat/completions` | OpenAI Chat Completions inbound |
| `POST /v1/responses` | OpenAI Responses inbound |
| `GET /v1/models` | Currently exposed models |
| `GET /v1/codex/models` | Same models in Codex catalog shape |
| `GET /health` | Health check |

Outbound traffic supports Anthropic Messages, OpenAI Chat Completions and OpenAI Responses.

- **Same protocol**: passed through as-is, rewriting only `model`.
- **Cross protocol**: converted through a canonical intermediate format, streaming and non-streaming alike. Reasoning effort, images and documents, structured output and tool definitions are mapped where possible; media the target cannot carry degrades to a text placeholder.

Google Generative AI is not available outbound. Convert such a provider to a compatible protocol, or let the agent call its native endpoint directly.

## Routing modes

### Direct

Tick providers and models from the inventory and the gateway routes by model ID. Use `provider/modelID` to disambiguate when two providers expose the same ID.

### Model mapping

Expose your own fixed model names, each mapped to any inventory model. `/v1/models` lists only the aliases.

- Three rows are seeded by default — `flash`, `plus`, `pro`. Rename freely; on a duplicate the earlier row wins.
- Up to ten mapping rows, up to three upstream models per row.
- Drag a row's leading number to reorder rows. That order is also the order used when dispatching to agents.

Mapping is for writing intent rather than model numbers into an agent: `pro` points at vendor A's flagship today and vendor B's tomorrow, with zero agent changes.

### Dispatch strategies

Each mapping row picks one of four strategies:

| Strategy | Behavior |
|---|---|
| First only | Always the first model in the row |
| Failover | Try in order; move on only when the previous upstream errors |
| Random | Pick one at random per request |
| Round robin | Rotate in order |

Failover can only reroute before response headers are sent; once a stream starts flowing, the route is fixed. After a successful failover, that model stays the default until the gateway restarts, at which point it begins again from the first.

Under "First only" and "Failover", the active model's index is highlighted green. Dragging model numbers reorders the row — the primary, the fallback chain, or the rotation order.

### Aliases in usage stats

Mapping mode rewrites the `model` field in responses to the alias by default.

Agents record the response model in their session logs, which is exactly what usage analytics reads. With rewriting on you see `pro` and `plus`; turn it off and you see the real upstream names.

Some clients infer context window or pricing from the model name, and an unknown alias degrades to their defaults. Turning rewriting off is the escape hatch for that. The gateway's own request log always records both the real model ID and the alias.

## Authentication

Inference endpoints require the gateway key. A random key is generated when you enable the gateway; send it as:

```http
Authorization: Bearer <gateway key>
```

or:

```http
x-api-key: <gateway key>
```

`/health` and the model lists are open so health checks and client discovery work. That also means another local process that knows the port is stopped from burning your upstream quota.

"Dispatch to Agent" writes the key automatically. For manual setups, copy it from the gateway page.

## Dispatch to agents

Dispatching writes a virtual provider named `router` pointing at the gateway, with the gateway key.

- It is a **full rebuild**: the existing `router` entry and all its models are cleared, then rewritten from the current gateway model list. Models removed from the gateway do not linger.
- If `router` was the active provider, it stays active. The previous default model is kept when still in the new list, otherwise the first one is used.
- Claude Code connects over Anthropic protocol; other supported apps get OpenAI-compatible entries.
- Codex additionally gets a model catalog URL so it fetches `/v1/codex/models` directly.

## Takeover and automatic sync

After a dispatch, the apps you picked become **managed**: the gateway keeps their `router` entry up to date.

- A managed app shows a "Managed by gateway" tag on its `router` provider in its config page. Hover the tag for details.
- Later changes on the gateway page to the access mode, model selection, mapping rows (names, targets, strategy, order), port or gateway key rebuild the `router` entry of every managed app automatically; no second dispatch needed. The "Managed agents" section on the gateway page lists each managed app with its model count and last sync time, and reports "Synced automatically to N agents".
- Automatic sync covers only those gateway settings. Changing model metadata (display name, context window and so on) in shared config still needs a manual "Dispatch to Agent".
- Editing the `router` entry on an app's config page (URL, key, model list, deleting the entry, an import overwriting it — any source) releases that app right away: the tag disappears, later gateway changes leave it alone, and a one-time notice says "Gateway takeover released (manual edit detected)".
- Switching the default model between already dispatched models, or enabling or disabling that provider, does not count as a manual edit. Takeover stays and those choices are preserved on the next automatic sync.
- Dispatching manually again re-takes over: the selected apps get a fresh managed record and any earlier manual edits are overwritten. Apps you did not select stay as they are.
- When a sync fails (file write error, unsupported protocol, app not installed), the app's tag turns into "Sync failed"; the gateway page shows the reason and offers Retry. Failures are never reported as success.
- Gateway config and managed records are stored per computer and runtime, so the desktop app and the uTools plugin each keep their own. Both write the same app config files, so after one runtime dispatches, the other runtime's managed record no longer matches the file and is released. This is expected.

## Request log and stats

The gateway page lists the last ten requests: target model, status, duration, input and output tokens, cache behavior. Mapping mode shows "alias → real model".

Four scopes are available:

- **Session** — since this gateway start, reset on restart.
- **Today**, **Month**, **Total** — aggregated by local date and persisted across restarts.

Success rate, token spend and cache hit rate are computed per scope. Cache hit rate is cache-read tokens divided by total input tokens (uncached input + cache read + cache write).

Gateway stats are separate from each agent's own log-based usage and are not summed with them.

## Desktop tray

The tray panel's Gateway tab reuses the same config: switch mode, tick direct models, add and edit mapping rows and strategies. Changes save immediately. The tray shows request count, success rate, token spend and cache hit rate.

## Read next

- [Providers and models](./providers)
- [Shared config](./common-config)
- [FAQ](./faq)
