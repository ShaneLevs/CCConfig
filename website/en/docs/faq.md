---
title: FAQ
---

# FAQ

## The agent still uses the old config

Check three things first:

1. **Start a new session.** Most CLIs read config at startup; a running session will not reload it. Exit and relaunch the agent.
2. **Check which file was written.** The app's Config tab shows the path it reads and writes. If that is not what you expect, the app may support a home-directory redirect (such as `CODEX_HOME`) set only in one shell.
3. **Look for higher-priority overrides.** A Codex model catalog missing required fields fails to load entirely. Claude Code env fields can come from several places, and the last write wins.

Also send the agent one message. A 401 means a wrong key, a 404 means a wrong endpoint path, and "model not found" means a typo in the ID.

## The desktop app cannot find Node.js

It stops on a guide page asking for Node.js. Usually Node lives under nvm, fnm or volta and is not on the PATH that Finder or the Start menu sees.

Point the app at it before launching:

```bash
# macOS
CCCONFIG_NODE=$(which node) open -a AgentDeck
```

```powershell
# Windows PowerShell
$env:CCCONFIG_NODE = (Get-Command node).Source
& "C:\Path\To\AgentDeck.exe"
```

Confirm with `node --version` that it is 18 or newer. Older versions are skipped during detection and look the same as "not installed".

The detailed reason is in `~/.ccconfig/logs/sidecar.log`.

## Gateway port is in use

The default is 17877. When it is taken the UI says so and the gateway does not start.

- Right after an update or reinstall, wait ten seconds: the gateway retries with backoff for about nine seconds while the old process exits.
- For a permanent conflict, pick another port. Running the desktop and uTools builds side by side already needs two different ports.
- To see who holds it: `lsof -i :17877` on macOS or Linux, `netstat -ano | findstr 17877` on Windows.

After changing the port, dispatch to agents again, or they keep pointing at the old address.

## Can both distributions run at once?

Yes. The uTools plugin and the desktop app share the data and local database in `~/.ccconfig/`, so both read the same configs and usage.

Differences to keep in mind:

- **Gateway**: each side configures its own port, toggle and key. Both can run, on different ports.
- **Search keywords**: uTools keyword launching exists only in the plugin; the desktop app switches from the left rail.
- **Desktop only**: tray panel, compact popup, launch at login, hide Dock icon, auto-update, and client detection in agent visibility.

Running them together is safe; writes hit disk immediately, so the later writer sees the earlier one's data.

## Do import and export leak keys?

Yes. The exported config string **contains plaintext API keys**; that is what makes it portable.

- Move it only over channels you trust, such as your own drive or an encrypted archive.
- Never paste it into chat, an issue, cloud storage or an online clipboard.
- Delete both the string and any copies once imported.

Subscription credentials do not take this path; they stay encrypted locally and never appear in an export.

## Do uTools and desktop share the same data?

Yes. Both read and write `~/.ccconfig/`, including the provider inventory, Claude config sets, usage aggregates and subscriptions.

On first load, the uTools build imports data the old plugin kept in the uTools host database into that shared directory. The import is idempotent and does not duplicate records.

The desktop build does not take part in uTools cloud sync, so cross-device movement happens only between uTools installs.

## Usage numbers do not match

Check the conventions first:

- **Input includes cache.** The "input" card is uncached input plus cache read plus cache write. A vendor dashboard may count only the uncached part.
- **Dates are local.** Session timestamps are UTC and are converted to local dates. Comparing across time zones can be off by a day.
- **Gateway stats are separate.** They come from gateway logs, not agent session logs, and are not added together.
- **Quota shows remaining.** A dashboard showing used percentage needs a conversion.

If an agent is always empty, check that it has run a session, that its session directory was not cleaned, and that its version has not changed the log format.

## Windows says the installer is unsafe

The installer is not code signed, so SmartScreen warns once. Click "More info" → "Run anyway".

This is the default behavior for any unsigned program, not a virus warning. If that matters to you, build from source or verify the asset hashes on the release page.

macOS shows the equivalent "cannot verify the developer" prompt; approve it under System Settings → Privacy & Security.

## Read next

- [Quick start](./getting-started)
- [Install](./install)
- [Data and privacy](./data-and-privacy)
