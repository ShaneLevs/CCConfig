# AgentDeck

[简体中文](README.md) | **English**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20uTools-blue)](#installation)
[![uTools](https://img.shields.io/badge/uTools-plugin-1a73e8)](https://u.tools/)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8D8)](https://tauri.app/)
[![Vue](https://img.shields.io/badge/Vue-3-42b883)](https://vuejs.org/)
[![GitHub stars](https://img.shields.io/github/stars/ShaneLevs/AgentDeck?style=social)](https://github.com/ShaneLevs/AgentDeck/stargazers)

A multi-app AI configuration manager, shipped as both a [uTools](https://u.tools/) plugin and a standalone desktop app (macOS / Windows).

It gives fifteen AI coding CLIs a single place to manage API providers, models, MCP servers, skills, plugins and token usage — and lets you switch between providers in one click instead of hand-editing TOML/YAML/JSON.

Product page, install steps and the full documentation: **<https://shanelevs.github.io/AgentDeck/en/>**

## Features

- **Unified app switcher** — fifteen AI CLIs plus a cross-agent "Common Config", each with independent, switchable API configurations
- **API config management** — read, save and switch provider configs per app, preserving every field the tool does not manage (unknown keys round-trip untouched)
- **Provider/model master data** — a shared provider and model database (AES-256-CBC encrypted keys with a machine-local key file) supporting OpenAI Chat Completions, OpenAI Responses, Anthropic Messages and Google Generative AI; dispatch it into any supported agent with one click
- **Local gateway** — expose selected providers/models at `http://127.0.0.1:<port>` and speak Anthropic, OpenAI Chat or OpenAI Responses to any local agent, with automatic cross-protocol conversion including streaming. Model mapping mode exposes fixed aliases (such as `pro` / `plus`); each alias can point to up to 3 upstream models with first-only, failover, random, or round-robin dispatch (a successful failover model stays the default for the rest of this gateway run and resets on gateway restart), and responses rewrite the model to the alias (on by default) so each agent's usage stats show the alias instead of the real upstream model name
- **MCP management** — per-app MCP server config plus a live tool-discovery canvas; shared MCP servers in Common Config mirror into local JSON files with a per-machine enable switch
- **Skill & plugin management** — install skills from SkillHub / ModelScope, or paste a skills.sh skill page URL / `npx skills add` command to install into `~/.agents/skills`; toggle them via the `.disabled` mechanism; manage Claude Marketplace plugins, OpenCode plugin arrays and Pi extensions
- **Usage analytics** — token usage, model distribution and GitHub-style contribution heatmaps, aggregated across agents in one view
- **Subscription quota** — use browser cookies for Open Design and API keys for OpenCode Go / Command Code, inspect 5-hour / weekly / monthly quota in the subscription page and desktop menu bar, and automatically link matching OpenCode Go / Command Code providers from Common Config so key changes take effect immediately
- **Batch edit, import/export, appearance** — one-click URL+key updates per provider group, configuration-string import/export (the string contains plaintext API keys; do not share or upload it), and a three-mode appearance setting (follow system / light / dark) with optional dark-mode animated backgrounds
- **Bilingual UI** — Simplified Chinese and English, follows the system language by default and can be switched in Settings → General

### Subscription privacy notice

The subscription quota feature reads local browser cookies, or uses an API key you paste, only after you enable the feature and add a subscription. On macOS, reading browser cookies decrypts the corresponding "Safe Storage" key through the system Keychain. Cookies and API keys are stored locally with AES-256-CBC encryption; the key is generated in `~/.ccconfig/crypto.key`, is readable only by the current user, and is never included in uTools sync. Credentials are sent only to the corresponding official domains: `open-design.ai` / `amr-api.open-design.ai`, `opencode.ai`, and `api.commandcode.ai`. They are never uploaded to AgentDeck servers or shared with any model provider. Common Config links store only the provider name and read the current key on every refresh instead of copying it. You can remove a subscription under "Common Config → Subscription", or disable the feature in Settings; once disabled, browser cookies are no longer read and quota APIs are no longer called.

## Supported apps

| App | Config location |
|---|---|
| Claude Code | `~/.claude/settings.json` (+ `~/.claude.json` for MCP) |
| OpenCode | `~/.config/opencode.json` / `opencode.jsonc` |
| Pi Agent | `~/.pi/agent/settings.json` + `models.json` |
| omp | `~/.omp/agent/models.yml` + `config.yml` |
| Reasonix | `~/.reasonix/config.toml` + `.env` (usage read from `stats/**/*.jsonl`) |
| Codex | `~/.codex/config.toml` + `models.json` |
| Kimi Code | `~/.kimi-code/config.toml` |
| MiniMax Code | `~/.minimax/config.yaml` |
| Qoder | `~/.qoder/settings.json` / `~/.qoder-cn/settings.json` |
| ZCode | `~/.zcode/v2/provider_config.json` |
| Hermes | `~/.hermes/config.yaml` |
| DSH (DeepSeek Harness) | `<DSH_HOME>/profiles/<profile>/cordis.patch.yml` |
| Grok Build | `~/.grok/config.toml` |
| Cline | `~/.cline/data/settings/providers.json` + `models.json` (MCP in `cline_mcp_settings.json`) |
| Command Code | `~/.commandcode/providers.json` + `settings.json` (keys in `auth.json`, MCP in `mcp.json`, taste in `taste/`) |

Field-level rules for every app are documented in [docs/architecture.md](docs/architecture.md) (Chinese).

## Installation

**uTools plugin** — search for **AgentDeck** in the uTools plugin store.

**Desktop app (macOS / Windows)** — download the `.dmg` (macOS) or `*-setup.exe` (Windows) from [Releases](https://github.com/ShaneLevs/AgentDeck/releases). Publishing a release makes GitHub Actions build and attach both installers automatically. Both require Node.js ≥ 18 on your machine (the app deliberately does not bundle a runtime).

Local build (current platform):

```bash
npm install
npm run tauri:build
# macOS → release/AgentDeck_<version>_<arch>.dmg
# Windows → release/AgentDeck_<version>_x64-setup.exe
# Tauri's own output stays in src-tauri/target/release/bundle/;
# scripts/collect-release.mjs copies it to release/
```

App data lives in `~/.ccconfig/` (`%USERPROFILE%\.ccconfig` on Windows). Closing the window keeps the app in the tray so the local gateway keeps serving: left-click the tray icon for the status panel (gateway stats, subscription usage, actions), right-click to reopen the main window.

If Node was installed via nvm/fnm/volta and the app cannot find it when launched from Finder / the Start menu, point it explicitly:

```bash
# macOS
CCCONFIG_NODE=$(which node) open -a AgentDeck
# Windows (PowerShell: set the variable, then launch the app)
$env:CCCONFIG_NODE = (Get-Command node).Source
& "C:\Path\To\AgentDeck.exe"
```

## Usage

In uTools, type a keyword to open the matching app — `AgentDeck` / `通用配置`, `Claude Code配置`, `OpenCode配置`, `Pi Agents配置`, `omp配置`, `Reasonix配置`, `Codex配置`, `Kimi Code配置`, `MiniMax Code配置`, `Qoder配置`, `ZCode配置`, `Hermes配置`, `dsh配置`, `Grok Build配置`, `Cline配置`, `Command Code配置`. Pasting a SkillHub / ModelScope link, a skills.sh skill page URL or an `npx skills add` command opens Skill install; `pi install <package>` opens Pi extension install.

The desktop app has no search box: it opens on Common Config and you switch apps from the left rail.

## Development

```bash
npm install
npm run dev          # uTools plugin dev server (localhost:5173)
npm run build        # uTools plugin → dist/
npm run build:app    # desktop renderer → dist-app/ + sidecar resources
npm run tauri:dev    # desktop app in dev mode
npm run tauri:build  # desktop app → release/*.dmg (macOS) or *-setup.exe (Windows)
npm run web:dev      # website (landing page + docs), localhost:5174
npm run web:build    # website → website/.vitepress/dist/
```

Both builds share `src/` and `public/preload/`; only the shell differs. Architecture notes and the constraints that keep this true are in [AGENTS.md](AGENTS.md) and [docs/architecture.md](docs/architecture.md).

## Releasing (maintainers)

```bash
npm run bump -- X.Y.Z   # updates all 5 version files; do not edit them by hand
npm run version:check   # includes the uTools release gate: skill + export-risk copy
npm run i18n:check
npm run routes:check
npm run services:check
npm test
npm run build
# only when explicitly requested, spawn a fresh subagent to audit dist/ with .agents/skills/utools-plugin-selfcheck; stop if it reports required fixes
# commit the release changes, push main, then:
git tag vX.Y.Z && git push origin vX.Y.Z
gh release create vX.Y.Z --generate-notes
```

- The tag must equal `v` + the `package.json` version. Publish a normal Release (not draft / prerelease) so the desktop build runs and the version is picked up by `releases/latest`.
- Desktop auto-update requires the Actions secret `TAURI_SIGNING_PRIVATE_KEY`. The private key must match `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`; add `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if the key has a password. Without the secret, only regular installers are published and no update artifacts are generated.
- The `updater-manifest` CI job merges platform `.sig` files and uploads `latest.json`. After publishing, confirm the Release contains the dmg / exe / `.app.tar.gz` / `.sig` / `latest.json`.
- Update endpoint: `https://github.com/ShaneLevs/AgentDeck/releases/latest/download/latest.json`. Versions only move forward; never reuse or overwrite the tag / assets of a published version. Ship a new patch release instead.
- macOS updater bundles require the `app` build target (the workflow uses `--bundles app,dmg`); the uTools plugin still needs `dist/` uploaded manually.

## Tech Stack

Vue 3 + Vite + TDesign Vue Next on the renderer; UI copy via vue-i18n with a shared `shared/i18n` JSON catalog used by Vue, preload, and Rust. A source-module preload handles all filesystem/network work, served through the uTools API or a Tauri v2 Node sidecar; only the panel bridge is bundled with esbuild. Config parsing via json5, js-yaml and smol-toml; MCP tool discovery via `@modelcontextprotocol/sdk`; background effects via ogl.

## License

[MIT](LICENSE)
