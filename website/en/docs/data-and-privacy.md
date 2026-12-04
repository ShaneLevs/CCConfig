---
title: Data and privacy
---

# Data and privacy

AgentDeck is a local tool. Configs, credentials and usage stay on your machine and are never uploaded to a server.

## Data directory

Everything lives in `~/.ccconfig/` (`%USERPROFILE%\.ccconfig` on Windows):

| Path | Contents |
|---|---|
| `db/` | Configs, provider inventory, usage aggregates, one file per document |
| `crypto.key` | This machine's encryption key |
| `logs/` | Runtime logs; check here first when something breaks |
| `client.json` | Desktop client preferences |

The directory is readable only by you. The uTools and desktop builds share it, so both see the same data.

Uninstalling does not remove it. Delete it by hand for a clean slate, and back up `db/` first.

## How API keys are stored

- Provider keys, Claude Code config keys and subscription credentials are encrypted before landing in the local store.
- The encryption key is generated per machine, stored with 0600 permissions, and excluded from cross-device sync.
- Plaintext keys leave the disk in exactly two situations: written into an agent's own config (some CLIs require plaintext), or in an exported config string.

::: warning Export strings are plaintext
The string produced by Export contains plaintext API keys so it can carry configs between machines. Do not share it, upload it, or paste it into any online service. Delete it once imported.
:::

**Keys written into agent configs** are managed by each CLI from then on. Several apps require plaintext in the file — Codex, Kimi, MiniMax, Hermes, Qoder, ZCode, Grok and Cline. AgentDeck sets those files to owner-only permissions, but that copy does not get AgentDeck's encryption.

## What subscription quota reads

Credentials are read only after you enable the feature and add a subscription.

### Browser cookies

Cookie-based subscriptions (currently Open Design) scan local browser cookie databases for that site's session cookie, then decrypt it:

- **Chromium-based**: Chrome, Edge, Brave, Chromium, Vivaldi, Arc, ego lite, Quark, QQ Browser and others. Chromium browsers outside the built-in list are discovered automatically.
- **Firefox**: read from the profile's cookie store.
- **Safari**: reads the macOS cookie file.

On macOS, decryption needs the Safe Storage key from the system Keychain and prompts on first use. Deny it and the read stops.

Only the hosts and cookie names the service declares are queried; only the matching cookie is decrypted. No other site's cookies are read.

### API keys

OpenCode Go and Command Code use only the key you paste. Their browser sessions and their CLI config files are never read.

### Where requests go

Credentials are sent only to each service's official domain:

| Service | Domain |
|---|---|
| Open Design | `open-design.ai`, `amr-api.open-design.ai` |
| OpenCode Go | `opencode.ai` |
| Command Code | `api.commandcode.ai` |

Never to an AgentDeck server, and never to a model provider. Auto-linked providers record only the provider name and read the current key from Shared config on every refresh; the credential is not copied.

## Turning it off

- **Disable the feature**: Settings → General → Subscription quota. No more cookie reads, no more quota calls.
- **Delete one subscription**: Shared config → Subscription; deletion clears the stored credential.
- **Remove everything**: delete the matching files under `~/.ccconfig/db/`, or the whole data directory (which also drops all configs and usage).

## Cross-device sync

The uTools build syncs a subset of documents through uTools data sync. Before syncing, it scrubs:

- Provider API keys.
- MCP `env` and `headers`.
- Provider and model request headers.
- Keys and extra fields inside Claude configs.

When pulling from the cloud, an empty remote value never overwrites a local credential.

Only portable config syncs: the provider and model inventory, the shared MCP master list, Claude config sets, group order and custom field names. Usage, gateway config, subscriptions, skill scenes, appearance, language and agent visibility stay local.

The desktop build does not participate in uTools sync.

## Network activity

Outside subscription quota and skill installs, AgentDeck only goes online when you ask it to:

| Action | Target |
|---|---|
| Install a skill from SkillHub or ModelScope | That site's download endpoint |
| Install from skills.sh | The official CLI, which downloads itself |
| Test a provider or fetch its model list | The base URL you entered |
| Check for desktop updates | GitHub releases |
| Discover MCP tools | The MCP server you configured |

Outbound requests validate the target address and reject cloud metadata, link-local and reserved ranges. A model service on your machine or LAN passes normally.

## Read next

- [Usage and subscriptions](./usage)
- [Shared config](./common-config)
- [Install](./install)
