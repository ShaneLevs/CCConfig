---
title: Development
---

# Development

For people who want to change the code or build it themselves. The renderer is Vue 3 + Vite + TDesign Vue Next, with json5, js-yaml and smol-toml for config parsing. The desktop shell is Tauri v2, and its local service runs on the Node.js already installed on your machine.

## Requirements

- Node.js ≥ 18 (runtime and packaging)
- npm
- Rust and Tauri's platform prerequisites for building the desktop app

## Commands

```bash
npm install

npm run dev          # uTools plugin dev server, localhost:5173
npm run build        # uTools plugin → dist/
npm run build:app    # desktop renderer → dist-app/ plus service resources
npm run tauri:dev    # desktop app in dev mode
npm run tauri:build  # desktop installer → release/
```

`tauri:build` produces a dmg on macOS or an NSIS installer on Windows, then copies it into `release/` at the repository root. Tauri's own output stays in `src-tauri/target/release/bundle/`.

## One codebase, two distributions

- `src/`, `shared/i18n/` and `public/preload/` are shared.
- `public/plugin.json` belongs to uTools.
- `src-tauri/` and `desktop/` belong to the desktop app.

The single build fork is the `IS_APP` flag in `vite.config.js`. Any API that exists on one side only needs a matching implementation on the other, or the build succeeds and the app breaks at runtime.

## Checks

```bash
npm run version:check   # the five version files agree
npm run i18n:check      # zh/en message keys and placeholders align
npm run routes:check    # every new app is wired into the router
npm run services:check  # service API matches the static allowlist
npm test                # full smoke suite
```

`build` and `build:app` run the first four before bundling and stop on any failure.

## Documentation site

The site lives in `website/` and uses VitePress. From the repository root:

```bash
npm run web:dev      # local preview, localhost:5174
npm run web:build    # static build
npm run web:preview  # preview the build
```

Chinese pages are in `website/docs/`, English in `website/en/docs/`. File names match pairwise; the sidebar is configured in `website/.vitepress/config.mjs`. The build fails on broken internal links, so a wrong relative path stops it.

## Architecture notes

Beyond user docs, two files describe the internals:

| File | Contents |
|---|---|
| [`AGENTS.md`](https://github.com/ShaneLevs/AgentDeck/blob/main/AGENTS.md) | Directory ownership, dual-distribution constraints, per-app write rules, release flow |
| [`docs/architecture.md`](https://github.com/ShaneLevs/AgentDeck/blob/main/docs/architecture.md) | Per-app data flow, field semantics, gateway and subscription internals |

Read the relevant section before changing an agent's write logic. It records the field-level compatibility requirements and the failures that shaped them.

## Releases

Maintainer flow:

```bash
npm run bump -- X.Y.Z   # update all five version files
npm run version:check
npm test
npm run build
git tag vX.Y.Z && git push origin vX.Y.Z
gh release create vX.Y.Z --generate-notes
```

The tag must equal `v` plus the version in `package.json`. Publishing a normal release makes CI build and attach the macOS and Windows installers, plus the auto-update manifest. The uTools `dist/` is still uploaded by hand.

## Contributing

- Bugs and feature requests go to [Issues](https://github.com/ShaneLevs/AgentDeck/issues).
- Run `npm test` and `npm run build` before opening a pull request.
- Prefix commit messages with `feat:`, `fix:`, `docs:` or `refactor:` and a short description.

## Read next

- [Supported apps](./agents)
- [Data and privacy](./data-and-privacy)
- [FAQ](./faq)
