---
title: Quick start
---

# Quick start

The first session has one goal: get a provider's model into one agent's config, then confirm in the terminal that it actually took effect. About three minutes.

## 1. Open AgentDeck

**uTools** — type a keyword in the uTools search box.

| Keyword | Opens |
|---|---|
| `AgentDeck` / `通用配置` | Shared config |
| `Claude Code配置` | Claude Code |
| `Codex配置` | Codex |
| `Grok Build配置` | Grok Build |
| `Command Code配置` | Command Code |

Other apps follow the same pattern — the app name plus `配置`, for example `OpenCode配置`, `Pi Agents配置`, `omp配置`. The keywords are Chinese in every UI language.

**Desktop** — launch from Finder or the Start menu. It opens on Shared config. The left rail switches apps; closing the window hides it to the tray and keeps the gateway running.

## 2. Pick an app

Choose the target app in the switcher. Each app has its own tab bar: Config, MCP, Skill / Plugin, Usage — whichever that app supports.

For example, Claude Code has config switching, MCP, skills, plugins and usage. Codex has only config and usage.

## 3. Add a provider

Go to **Shared config → Config** and click "Add provider".

1. Search the provider in "Prefill from models.dev" — `openai`, `deepseek`, `siliconflow`. Name, base URL and protocol are filled in.
2. Add the API key. It can stay empty for now.
3. Check the **API type**: OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, or Google Generative AI.

Providers and models are a cross-agent inventory, so one entry serves every agent. When you leave a field, AgentDeck tries to match a bundled model preset and fills in context window, pricing and reasoning levels.

## 4. Add a model

Inside the provider card, click "Add model" and enter a model ID such as `gpt-5-codex` or `claude-sonnet-4-5`.

For many models at once, use "Batch add": filter by ID, tick the rows, confirm. Duplicate IDs are skipped automatically.

Model metadata is optional. Context window and max output are written to agents that understand them; leave them blank and the agent's own defaults apply.

## 5. Dispatch to agents

Click "Dispatch to Agent", pick providers and models (ticking a provider selects all its models), then tick the target agents.

::: tip Protocol limits
Claude Code accepts only Anthropic Messages providers. Codex writes Responses providers only. Cline accepts OpenAI Chat Completions only. Google Generative AI is native in OpenCode, Pi, omp, Reasonix, Kimi Code and DSH; the rest need a compatible protocol or the gateway.
:::

Dispatch merges: it writes the selected providers and models and leaves everything else in the agent's config untouched. Each target reports success or failure on its own.

## 6. Verify in the terminal

Open a **new** terminal window and start that agent. Most CLIs read config at startup; a running session will not reload it.

Examples:

- Claude Code: run `claude` and check in the session that the model and API endpoint match what you dispatched.
- Codex: run `codex` and check whether the dispatched model appears in the model picker.
- Any agent: send one message and confirm there is no 401 or 404.

If nothing changed, see "Agent still uses the old config" in the [FAQ](./faq).

## Where to go next

- Open an app's own Config tab to read and write its file directly. Claude Code also keeps multiple named configs you can switch between.
- Start the gateway to give several agents one shared provider pool. See [Local gateway](./gateway).
- Collect common MCP servers into Shared config and mirror them to local JSON files. See [MCP servers](./mcp).
- Install a few skills, or connect subscription quota. See [Skills and plugins](./skills) and [Usage and subscriptions](./usage).

## Read next

- [Install](./install)
- [Providers and models](./providers)
- [Supported apps](./agents)
