---
title: 支持的应用
---

# 支持的应用

AgentDeck 支持十五个 AI 编程 CLI。每个应用独立配置、独立页签，能力按该应用实际提供的东西取舍。

## 能力对照

| 应用 | 配置 | MCP | Skill | 插件 / 扩展 | 统计 |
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

Command Code 另有「Taste」页签，用于管理它的偏好学习包。

## 配置文件位置

| 应用 | 配置文件 |
|---|---|
| Claude Code | `~/.claude/settings.json`（MCP 在 `~/.claude.json`） |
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

Windows 下把 `~` 换成 `%USERPROFILE%`。部分应用支持用环境变量重定向主目录，AgentDeck 会跟随：

| 应用 | 环境变量 |
|---|---|
| Codex | `CODEX_HOME` |
| Grok Build | `GROK_HOME` |
| DSH | `DSH_HOME`、`DSH_PROFILE` |
| Reasonix | `REASONIX_HOME`（Windows 默认 `%APPDATA%\reasonix`） |
| MiniMax Code | `MINIMAX_DATA_DIR` |
| Hermes | `HERMES_HOME`（Windows 默认 `%LOCALAPPDATA%\hermes`） |
| Cline | `CLINE_DIR`、`CLINE_DATA_DIR` |
| omp | `OMP_PROFILE`、`PI_CODING_AGENT_DIR` |
| Claude Code 插件 | `CLAUDE_CONFIG_DIR` |

## 写入规则

所有应用共用的原则：

- **只改认识的字段**：不认识的键读进来再写回去，值不变。
- **解析失败就报错**：配置文件格式不对时中止写入，避免把整份文件覆盖成空。
- **权限收紧**：含凭据的文件写入后设为仅当前用户可读（Windows 忽略这一步）。
- **在用检查**：正在被引用的供应商或模型不允许直接删除，先切换默认项。

各应用的细节差异：

- **Claude Code**：每套配置可选 `ANTHROPIC_AUTH_TOKEN` 或 `ANTHROPIC_API_KEY`，两者互斥。切换配置时写受管 env 字段，清掉非受管的旧值，再合并额外字段。模型槽位支持标注 1M 上下文。
- **Codex**：只写当前版本认识的字段。`wire_api` 固定为 `responses`；`base_url` 必须停在版本段，Codex 自己追加端点路径。模型目录里缺必填字段会导致整份目录加载失败，所以目录为空时不会写入引用。
- **Cline**：`providers.json` 有严格校验，字段不合法会被静默丢弃并回落到内置账号，因此写入前会逐项检查。
- **Qoder**：区分国际版 `~/.qoder` 与国内版 `~/.qoder-cn`，各自独立。
- **DSH**：API Key 不写进 `cordis.patch.yml`，而是写进 `<DSH_HOME>/.credentials.yaml`，配置里只留引用名。
- **Reasonix**：`config.toml` 的 `[ui]`、`[tools]` 等其他小节原样保留；受管字段之外的键单独保存后写回。

## 显示与排序

「设置 → Agent 显示」控制哪些应用出现在切换器和统计分组里。勾掉一个应用，它会从左侧栏、下拉菜单和 uTools 启动指令里一起消失。

拖动可以调整顺序。默认顺序把已经有统计能力的应用排在前面，自定义过的顺序会一直保留。

## 相关阅读

- [快速开始](./getting-started)
- [供应商与模型](./providers)
- [常见问题](./faq)
