---
title: Skills and plugins
---

# Skills and plugins

A skill is an instruction package with a `SKILL.md` that gives an agent a reusable way of working. A plugin is each CLI's own extension mechanism, and the shape differs per app.

## Shared skills

**Shared config → Skill** manages the skills under `~/.agents/skills`, a directory convention several CLIs share. Anything placed there is visible to every agent that reads it.

### Installing

Click "Install Skill". The input accepts four forms:

| Input | Example |
|---|---|
| SkillHub detail page | `https://skillhub.cn/skills/<skill>` |
| ModelScope page | `https://modelscope.cn/skills/@<author>/<skill>` |
| skills.sh detail page | `https://skills.sh/<owner>/<repo>/<skillId>` |
| `npx skills add` command | `npx skills add owner/repo --skill name` |

The first two use the built-in download path and unpack straight into the target directory. The last two call the official skills.sh CLI, which always writes to `~/.agents/skills`; that path checks the Node version first (the CLI requires Node ≥ 22.20.0). If the target directory already exists you are asked whether to overwrite.

In uTools you can also paste a link or command straight into the search box; it lands on the same install dialog. `pi install <package>` opens Pi extension install instead.

### Enabling and the disabled directory

- Enable and disable are **physical moves**: enabled skills live in `~/.agents/skills/<name>`, disabled ones move to `.disabled/`, a sibling of the skills root.
- The disabled directory sits beside the root rather than inside it, because some agents recurse through the root and would treat disabled skills as available.
- Uninstalling removes the entry itself. For a symlink, only the link is removed; the target directory is untouched.
- Skills mounted through symlinks are recognized and toggled normally.

### Scenes

Scenes switch a group of skills per occasion — "writing", "frontend" and so on.

- Each scene binds a set of skills. Switching moves the bound skills into `~/.agents/skills` and everything else into `.disabled/`.
- Scenes are stored per machine, so each device keeps its own combinations.
- A bound skill that is not installed yet is recorded as missing and enabled automatically once installed.
- Ticking a skill updates the current scene binding; deleting a skill cleans it out of every scene.

## Claude Code plugins

**Claude Code → Plugin** manages marketplace repositories and plugins.

- Add a repository from a GitHub URL, an `owner/repo` shorthand, or a local path.
- Installed plugins can be enabled, disabled, updated and uninstalled.
- "Browse" lists a repository's plugins with search over name, description and tags.

The plugin directory is `CLAUDE_CONFIG_DIR/plugins`, defaulting to `~/.claude/plugins`.

## OpenCode plugins

**OpenCode → Plugin** edits the `plugin` array in `opencode.json`.

- Add by npm package name, for example `@scope/opencode-plugin`.
- Uninstalling removes the entry from the array.
- Hand-written entries in that array stay intact.

## Pi Agent extensions

**Pi Agent → Plugin** manages Pi extension packages.

- Accepts an npm package name or a prefixed form such as `npm:@scope/pi-extension`.
- "Update all" runs `pi update --extensions` for every installed extension.
- "Browse marketplace" lists installable packages.

Pi skills come from installed extension packages and are shown read-only on the Skill tab.

## Other apps

| App | Directory |
|---|---|
| Claude Code | `~/.claude/skills` plus project-level `.claude/skills` |
| OpenCode | `~/.config/opencode/skills` |
| Grok Build | `~/.grok/skills` |
| Cline | `~/.cline/skills` (also reads `~/.agents/skills`) |
| Command Code | `~/.commandcode/skills` |

Toggling in these directories also uses a `.disabled/` sibling of the skills root. Claude Code additionally lets you move a project-level skill into the user directory.

## Read next

- [MCP servers](./mcp)
- [Shared config](./common-config)
- [Supported apps](./agents)
