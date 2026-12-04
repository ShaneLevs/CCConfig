---
title: Install
---

# Install

The two distributions install independently and can coexist on the same machine.

## uTools plugin

1. Install [uTools](https://u.tools/) for macOS or Windows.
2. Search for **AgentDeck** in the plugin store and install it.
3. Type `AgentDeck` (or `通用配置`) in the uTools search box to open it.

The plugin runs while uTools runs. Quitting uTools stops the plugin and with it the gateway.

## Desktop app

Download the installer for your platform from [Releases](https://github.com/ShaneLevs/AgentDeck/releases):

| Platform | File |
|---|---|
| macOS | `AgentDeck_<version>_<arch>.dmg` |
| Windows | `AgentDeck_<version>_x64-setup.exe` |

You can also build locally — see [Development](./development).

The installers are not code signed:

- macOS may say the developer cannot be verified. Open System Settings → Privacy & Security and click "Open Anyway".
- Windows SmartScreen shows "Windows protected your PC". Click "More info" → "Run anyway". This is the normal prompt for unsigned installers.

### Node.js is an external dependency

The desktop app reuses the Node.js already installed on your machine to run its local service. It does **not** bundle a runtime. Check first:

```bash
node --version
# v18 or newer required
```

Without Node.js the app stops on a guide page that tells you what to install and where to find the log.

### When Node.js is not found

Node installed through nvm, fnm or volta usually is not on the PATH that Finder or the Start menu sees. Point the app at it explicitly:

```bash
# macOS
CCCONFIG_NODE=$(which node) open -a AgentDeck
```

```powershell
# Windows PowerShell
$env:CCCONFIG_NODE = (Get-Command node).Source
& "C:\Path\To\AgentDeck.exe"
```

For a permanent fix, put the variable in your shell profile (macOS) or user environment variables (Windows).

## Auto-update

The desktop app checks for updates under Settings → About, downloads in the background, then offers "Restart and install".

The update manifest comes from the GitHub release:

```text
https://github.com/ShaneLevs/AgentDeck/releases/latest/download/latest.json
```

Builds without the signing key publish plain installers only, so you reinstall manually. Version numbers only move forward; published assets are never overwritten.

## Data directory

Both distributions share `~/.ccconfig/` (`%USERPROFILE%\.ccconfig` on Windows). Install the plugin first and the desktop app already has your configs and usage.

Uninstalling keeps this directory. Remove it by hand for a clean slate — see [Data and privacy](./data-and-privacy).

## Read next

- [Quick start](./getting-started)
- [Data and privacy](./data-and-privacy)
- [FAQ](./faq)
