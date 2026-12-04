---
title: Supported apps
---

# Supported apps

AgentDeck supports fifteen AI coding CLIs. Each has its own config and tabs, with capabilities following what that app actually offers.

## Capability matrix

| App | Config | MCP | Skills | Plugins / extensions | Usage |
|---|:--:|:--:|:--:|:--:|:--:|
| Claude Code | ✓ | ✓ | ✓ | ✓ | ✓ |
| OpenCode | ✓ | ✓ | ✓ | ✓ | ✓ |
| Pi Agent | ✓ | ✓ | ✓ | ✓ | ✓ |
| omp | ✓ | — | — | — | ✓ |
| Reasonix | ✓ | — | — | — | ✓ |
| Codex | ✓ | — | — | — | ✓ |
| Kimi Code | ✓ | — | — | — | ✓ |
| MiniMax Code | ✓ | — | — | — | ✓ |
| Qoder | ✓ | — | — | — | — |
| ZCode | ✓ | — | — | — | ✓ |
| Hermes | ✓ | — | — | — | — |
| DSH | ✓ | — | — | — | ✓ |
| Grok Build | ✓ | ✓ | ✓ | — | ✓ |
| Cline | ✓ | ✓ | ✓ | — | ✓ |
| Command Code | ✓ | ✓ | ✓ | — | ✓ |

Command Code also has a Taste tab for its preference-learning packages.

## Config file locations

| App | Config |
|---|---|
| Claude Code | `~/.claude/settings.json` (MCP in `~/.claude.json`) |
| OpenCode | `~/.config/opencode.json` / `opencode.jsonc` |
| Pi Agent | `~/.pi/agent/settings.json` + `models.json` |
| omp | `~/.omp/agent/models.yml` + `config.yml` |
| Reasonix | `~/.reasonix/config.toml` + `.env` |
| Codex | `~/.codex/config.toml` + `models.json` |
| Kimi Code | `~/.kimi-code/config.toml` |
| MiniMax Code | `~/.minimax/config.yaml` |
| Qoder | `~/.qoder/settings.json` / `~/.qoder-cn/settings.json` |
| ZCode | `~/.zcode/v2/provider_config.json` |
| Hermes | `~/.hermes/config.yaml` |
| DSH | `<DSH_HOME>/profiles/<profile>/cordis.patch.yml` |
| Grok Build | `~/.grok/config.toml` |
| Cline | `~/.cline/data/settings/providers.json` + `models.json` |
| Command Code | `~/.commandcode/providers.json` + `settings.json` |

On Windows, `~` is `%USERPROFILE%`. Some apps allow redirecting the home directory through an environment variable, and AgentDeck follows:

| App | Variable |
|---|---|
| Codex | `CODEX_HOME` |
| Grok Build | `GROK_HOME` |
| DSH | `DSH_HOME`, `DSH_PROFILE` |
| Reasonix | `REASONIX_HOME` (defaults to `%APPDATA%\reasonix` on Windows) |
| MiniMax Code | `MINIMAX_DATA_DIR` |
| Hermes | `HERMES_HOME` (defaults to `%LOCALAPPDATA%\hermes` on Windows) |
| Cline | `CLINE_DIR`, `CLINE_DATA_DIR` |
| omp | `OMP_PROFILE`, `PI_CODING_AGENT_DIR` |
| Claude Code plugins | `CLAUDE_CONFIG_DIR` |

## Write rules

Principles every app shares:

- **Touch only known fields**: unknown keys are read and written back unchanged.
- **Fail loudly on bad input**: an unparsable file aborts the write instead of being overwritten with an empty one.
- **Tighten permissions**: files holding credentials end up readable only by you (skipped on Windows).
- **In-use guard**: a provider or model still referenced cannot be deleted until the default moves elsewhere.

Per-app differences:

- **Claude Code**: each config uses either `ANTHROPIC_AUTH_TOKEN` or `ANTHROPIC_API_KEY`, never both. Switching writes the managed env fields, clears stale unmanaged ones, then merges extra fields. Model slots can be marked 1M context.
- **Codex**: only fields the current version understands are written. `wire_api` is fixed to `responses`, and `base_url` must stop at the version segment because Codex appends the endpoint path itself. A model catalog missing required fields fails to load entirely, so an empty catalog is never referenced.
- **Cline**: `providers.json` is validated strictly. An invalid entry is silently dropped and the app falls back to its built-in account, so every field is checked before writing.
- **Qoder**: the international `~/.qoder` and the China `~/.qoder-cn` builds are handled separately.
- **DSH**: API keys go into `<DSH_HOME>/.credentials.yaml`, not `cordis.patch.yml`; the config keeps only a reference name.
- **Reasonix**: other sections of `config.toml`, such as `[ui]` and `[tools]`, are preserved; keys outside the managed field set are stashed and written back.

## Visibility and ordering

Settings → Agent display controls which apps appear in the switcher and in the usage grouping. Unticking one removes it from the left rail, the dropdown, and its uTools keyword.

Dragging reorders. The default order puts apps with usage support first; a custom order stays as you set it.

## Read next

- [Quick start](./getting-started)
- [Providers and models](./providers)
- [FAQ](./faq)
