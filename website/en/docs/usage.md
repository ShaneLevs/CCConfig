---
title: Usage and subscriptions
---

# Usage and subscriptions

The usage pages answer two questions: how many tokens went through recently, and how much subscription quota is left.

## Where token usage comes from

Except for the gateway, AgentDeck does not proxy agent traffic. It reads the session logs and databases each CLI already writes, parses per-call usage, and aggregates.

| App | Source |
|---|---|
| Claude Code | `~/.claude/projects/**/*.jsonl` |
| OpenCode | `~/.local/share/opencode/opencode.db` |
| Pi Agent | `~/.pi/agent/sessions/**/*.jsonl` |
| omp | session `.jsonl` files plus archived `.jsonl.gz` |
| Reasonix | `~/.reasonix/stats/<date>.jsonl` |
| Codex | `CODEX_HOME/sessions/**/*.jsonl` |
| Kimi Code | `~/.kimi-code/sessions/**/wire.jsonl` |
| MiniMax Code | `~/.minimax/v2/sessions/**/messages.jsonl` |
| ZCode | `~/.zcode/cli/db/db.sqlite` |
| Grok Build | `~/.grok/sessions/<cwd>/<session>/usage.json` |
| DSH | `<DSH_HOME>/sessions/**/session*.jsonl` |
| Cline | `~/.cline/data/sessions/<session>/<session>.json` |
| Command Code | `~/.commandcode/projects/<project>/<session>.jsonl` |

Qoder and Hermes do not record per-call usage, so they have no usage tab.

Conventions worth knowing:

- **Input includes cache**: the "input" card is uncached input plus cache read plus cache write. Per-model detail shows the uncached portion.
- **Local dates**: session timestamps are UTC and are converted to the local date when bucketed. Otherwise early-morning usage in UTC+8 lands on the previous day.
- **History persists**: daily aggregates are stored locally, so cleaning or rotating the source files does not reset the numbers.
- **Parsing runs in the background**: the first visit to a page can take a few seconds; later visits hit the cache.

## Page layout

### Summary cards

Total tokens, input tokens (cache included), output tokens, filtered by a date range (7 days, 30 days, or custom).

### Heatmap

A GitHub contribution-style grid, one cell per day, darker for heavier usage. Hovering shows that day's breakdown grouped by agent.

### Token chart

**Shared config → Usage** merges every agent. Bars stack by day or by week, and you can split by model or by agent. Spans over 30 days switch to weekly buckets automatically.

The top six categories in range get their own color; the rest fold into "Other". Hovering one category on one day dims the other categories and days so a single trend stands out.

### Model distribution

Session counts and token share per model. A single session can use several models, so per-model session counts can exceed the total.

## Subscription quota

**Shared config → Subscription** tracks third-party subscriptions you own, showing 5-hour, weekly and monthly windows.

### Supported services

| Service | Credential |
|---|---|
| Open Design | Browser session cookie |
| OpenCode Go | API key |
| Command Code | API key |

### Getting the credential

For **cookie** services, AgentDeck scans local browser logins:

- Chromium-based browsers: Chrome, Edge, Brave, Chromium, Vivaldi, Arc, ego lite, Quark, QQ Browser and others; Firefox and Safari too.
- Chromium browsers outside the built-in list are discovered automatically.
- macOS asks for Keychain permission on first read; approve it.
- If nothing is found, "Select directory" points at a browser profile directly.
- You can also paste a cookie by hand from DevTools → Application → Cookies. Pasting the bare value works.

For **API key** services, paste the key; refreshes call the vendor's official usage endpoint.

### Auto-linked providers

If Shared config already has a provider pointing at OpenCode Go or Command Code, a subscription appears with a "From Shared config" badge.

- These entries do not copy the key. Each refresh reads it from Shared config, so changing it there takes effect immediately.
- Pasting a key on the subscription page takes over the entry, and it stops following Shared config.
- Deleting an auto entry keeps it from coming back for that provider; removing the provider from Shared config clears the marker too.

### Display

Each quota window gets a row: name, "N% left" and a progress bar, with used and limit plus reset time below.

The whole app uses **remaining** semantics: a fuller bar means more headroom. 30% or less turns orange, 10% or less turns red.

Expired credentials are never deleted automatically. Log back in or paste a new key, then refresh.

## Desktop tray

The tray panel's Usage tab shows the same stats plus a ring per subscription.

- Left-click the tray icon for the panel; right-click opens the main window.
- Each subscription card has a manual refresh in the corner; failures keep the cached value and stay quiet.
- A compact popup form shows gateway tokens, live output rate and subscription rings in one row.

## Turning it off

Disable the switch under Settings → General → Subscription quota:

- No browser cookie is read.
- No quota endpoint is called.
- Saved subscriptions stay on disk and work again when you re-enable it.

You can also delete subscriptions one at a time; deletion clears the stored credential.

## Read next

- [Data and privacy](./data-and-privacy)
- [Local gateway](./gateway)
- [Shared config](./common-config)
