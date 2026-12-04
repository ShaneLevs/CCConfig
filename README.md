# AgentDeck

**简体中文** | [English](README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20uTools-blue)](#安装)
[![uTools](https://img.shields.io/badge/uTools-plugin-1a73e8)](https://u.tools/)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8D8)](https://tauri.app/)
[![Vue](https://img.shields.io/badge/Vue-3-42b883)](https://vuejs.org/)
[![GitHub stars](https://img.shields.io/github/stars/ShaneLevs/AgentDeck?style=social)](https://github.com/ShaneLevs/AgentDeck/stargazers)

多应用 AI 配置管理工具，同时提供 [uTools](https://u.tools/) 插件与独立桌面应用（macOS / Windows）两种形态。

把十五个 AI 编程 CLI 的供应商、模型、MCP、Skill、插件与 Token 用量收进一个界面，一键切换供应商，不必再手改 TOML/YAML/JSON。

产品介绍、安装步骤与完整使用文档：**<https://shanelevs.github.io/AgentDeck/>**

## 功能特性

- **统一应用切换** — 十五个 AI CLI + 跨 agent 的「通用配置」，各自独立配置，一键切换
- **API 配置管理** — 逐应用读取、保存、切换供应商配置，本工具不管理的字段原样保留（未知键往返不丢）
- **供应商/模型主数据** — 共享的供应商与模型库（API Key AES-256-CBC 加密），支持 OpenAI Chat Completions / OpenAI Responses / Anthropic Messages / Google Generative AI 四类协议，一键下发到任意受支持的 agent
- **本地网关** — 把选中的供应商/模型暴露在 `http://127.0.0.1:<port>`，对本机任意 agent 提供 Anthropic / OpenAI Chat / OpenAI Responses 三种协议，跨协议自动转换（含流式）；「模型映射」模式下用固定映射名（如 `pro` / `plus`）对外，每个映射名可配置最多 3 个上游模型，支持只使用第一个 / 报错自动切换 / 随机调用 / 依次调用四种调配策略（报错自动切换成功后本次网关运行期间默认使用成功的模型，网关重启后从第一个模型重新开始；只使用第一个与报错自动切换下，在用模型的序号会标绿；行内模型可拖动序号调整首选 / 降级 / 轮换顺序）；换上游只改映射，响应里的 model 也会改写成映射名（默认开，可关），所以各 agent 的使用统计显示的是映射名而不是上游真实模型名
- **MCP 管理** — 逐应用 MCP Server 配置 + 实时工具发现画布；查看工具时只按已保存的服务器名读取配置，网络连接经过公网地址校验，子进程仅继承必要环境变量；通用配置里的共享 MCP 按机器开关镜像写入本地 JSON 文件
- **Skill 与插件管理** — 从 SkillHub / 魔搭社区安装 Skill，或粘贴 skills.sh 详情页链接 / `npx skills add` 命令一键安装到 `~/.agents/skills`，并用 skills 同级的 `.disabled` 停用目录启停；管理 Claude Marketplace 插件、OpenCode plugin 数组、Pi Extension
- **使用统计** — Token 用量、模型分布、GitHub 风格贡献墙热力图；通用统计页另有按天/按周堆叠的 Token 柱状图，可按模型或 Agent 拆分看用量构成
- **订阅用量** — 支持 Open Design（浏览器 Cookie）以及 OpenCode Go / Command Code（API Key），查询 5 小时／周／月额度并显示在订阅页和桌面版托盘；通用配置里已有对应的 OpenCode Go / Command Code 供应商时会自动关联，更换 Key 后即时生效
- **批量编辑 / 导入导出 / 外观** — 按供应商聚合一键改 URL+Key，支持导入导出配置字符串（字符串包含明文 API Key，请勿分享或上传）；外观支持跟随系统 / 固定浅色 / 固定深色，深色下可选动态背景特效
- **中英双语** — 默认跟随系统语言，可在「设置 → 通用」中切换简体中文 / English

### 订阅用量隐私说明

订阅用量功能仅在你启用并添加订阅后，读取本机浏览器（Chrome、Edge、Brave、ego lite、Quark 等 Chromium 系应用，以及 Firefox、Safari）的 Cookie，或使用你粘贴的 API Key。macOS 读取浏览器 Cookie 时会通过系统 Keychain 解密对应的 Safe Storage 密钥。Cookie 与 API Key 仅保存在本机并以 AES-256-CBC 加密（密钥文件 `~/.ccconfig/crypto.key`，仅本人可读写，不进入 uTools 同步），只会发送到对应服务的官方域名：`open-design.ai` / `amr-api.open-design.ai`、`opencode.ai`、`api.commandcode.ai`。这些凭据不会上传到 AgentDeck 服务器，也不会提供给任何模型供应商。通用配置的自动关联只记录供应商名，每次刷新实时读取那里的 Key，不复制凭证。用户可在「通用配置 → 订阅」删除订阅，或在设置中关闭订阅用量；关闭后不再读取浏览器 Cookie 或调用订阅用量接口。

## 支持的应用

| 应用 | 配置文件 |
|---|---|
| Claude Code | `~/.claude/settings.json`（MCP 在 `~/.claude.json`） |
| OpenCode | `~/.config/opencode.json` / `opencode.jsonc` |
| Pi Agent | `~/.pi/agent/settings.json` + `models.json` |
| omp | `~/.omp/agent/models.yml` + `config.yml`（统计读 `sessions/**` 与 `archive/sessions/**`）|
| Reasonix | `~/.reasonix/config.toml` + `.env`（统计读 `stats/**/*.jsonl`） |
| Codex | `~/.codex/config.toml` + `models.json` |
| Kimi Code | `~/.kimi-code/config.toml` |
| MiniMax Code | `~/.minimax/config.yaml` |
| Qoder | `~/.qoder/settings.json` / `~/.qoder-cn/settings.json` |
| ZCode | `~/.zcode/v2/provider_config.json` |
| Hermes | `~/.hermes/config.yaml` |
| DSH（DeepSeek Harness） | `<DSH_HOME>/profiles/<profile>/cordis.patch.yml` |
| Grok Build（xAI 官方 CLI） | `~/.grok/config.toml` |
| Cline | `~/.cline/data/settings/providers.json` + `models.json`（MCP 在 `cline_mcp_settings.json`） |
| Command Code | `~/.commandcode/providers.json` + `settings.json`（key 在 `auth.json`，MCP 在 `mcp.json`，Taste 在 `taste/`） |

各应用的字段级规则见 [docs/architecture.md](docs/architecture.md)。

## 安装

**uTools 插件** — 在 uTools 插件商店搜索 **AgentDeck** 安装。

**桌面应用（macOS / Windows）** — 从 [Releases](https://github.com/ShaneLevs/AgentDeck/releases) 下载 `.dmg`（macOS）或 `*-setup.exe`（Windows）。发布 Release 时 GitHub Actions 会自动构建并挂上这两个安装包；都需要本机已安装 Node.js ≥ 18（应用刻意不内置运行时）。

本地构建（当前平台）：

```bash
npm install
npm run tauri:build
# macOS → release/AgentDeck_<版本>_<arch>.dmg
# Windows → release/AgentDeck_<版本>_x64-setup.exe
# Tauri 原始产物仍在 src-tauri/target/release/bundle/ 下，
# scripts/collect-release.mjs 在构建末尾复制一份到仓库根的 release/
```

应用数据存放于 `~/.ccconfig/`（Windows 为 `%USERPROFILE%\.ccconfig`）。关闭窗口只是隐藏到托盘，本地网关继续运行：左键单击托盘图标打开状态面板（网关统计、订阅用量、快捷动作），右键单击显示窗口。

如果 Node 是通过 nvm/fnm/volta 安装的、从 Finder / 开始菜单启动后应用找不到它，可显式指定：

```bash
# macOS
CCCONFIG_NODE=$(which node) open -a AgentDeck
# Windows（PowerShell，先设置变量再启动应用）
$env:CCCONFIG_NODE = (Get-Command node).Source
& "C:\Path\To\AgentDeck.exe"
```

## 使用方式

uTools 中输入关键词唤起对应应用：`AgentDeck` / `通用配置`（指向通用配置）、`Claude Code配置`、`OpenCode配置`、`Pi Agents配置`、`omp配置`、`Reasonix配置`、`Codex配置`、`Kimi Code配置`、`MiniMax Code配置`、`Qoder配置`、`ZCode配置`、`Hermes配置`、`dsh配置`、`Grok Build配置`、`Cline配置`、`Command Code配置`。粘贴 SkillHub / 魔搭链接、skills.sh 详情页链接或 `npx skills add` 命令进入 Skill 安装；`pi install <包名>` 进入 Pi Extension 安装。

独立桌面应用没有搜索框：启动后进入「通用配置」，通过左侧栏切换应用。

## 开发

```bash
npm install
npm run dev          # uTools 插件开发服务器 (localhost:5173)
npm run build        # uTools 插件 → dist/
npm run build:app    # 桌面版渲染层 → dist-app/ + sidecar 资源
npm run tauri:dev    # 桌面版开发模式
npm run tauri:build  # 桌面版打包 → release/*.dmg（macOS）或 *-setup.exe（Windows）
npm run web:dev      # 产品站（落地页 + 文档），localhost:5174
npm run web:build    # 产品站 → website/.vitepress/dist/
```

两个发行版共用 `src/` 与 `public/preload/`，只有外壳不同。架构说明与维持这一点的约束见 [AGENTS.md](AGENTS.md) 与 [docs/architecture.md](docs/architecture.md)。

## 发版（维护者）

```bash
npm run bump -- X.Y.Z   # 同步 5 处版本号，勿手改单个文件
npm run version:check   # 含 uTools 发版门禁：skill + 导出风险文案
npm run i18n:check
npm run routes:check
npm run services:check
npm test
npm run build
# 仅在明确需要时，新开子代理用 .agents/skills/utools-plugin-selfcheck 审查 dist/；有必须整改就停止发版
# 提交本次发布改动并推送 main，然后：
git tag vX.Y.Z && git push origin vX.Y.Z
gh release create vX.Y.Z --generate-notes
```

- tag 必须等于 `v` + `package.json` 版本；发布正式 Release（非 draft / prerelease），才会触发桌面版构建并进入 `releases/latest`。
- 桌面版自动更新依赖 Actions Secret `TAURI_SIGNING_PRIVATE_KEY`，私钥必须与 `src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey` 成对；私钥有密码时再加 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。Secret 缺失时只发布普通安装包，不会生成更新包。
- CI 的 `updater-manifest` job 会合并各平台 `.sig` 并上传 `latest.json`。发布后确认 Release 包含 dmg / exe / `.app.tar.gz` / `.sig` / `latest.json`。
- 更新源：`https://github.com/ShaneLevs/AgentDeck/releases/latest/download/latest.json`。版本号只增不减，不要复用或覆盖同一版本的 tag / 资产；发坏了升补丁版本重发。
- macOS 更新包需要 `app` 构建目标（workflow 已用 `--bundles app,dmg`）；uTools 插件仍需手动上传 `dist/`。

## 技术栈

渲染层 Vue 3 + Vite + TDesign Vue Next；文案用 vue-i18n 与共享的 `shared/i18n` JSON（Vue / preload / Rust 三端共用）。文件读写与网络请求全部在源码模块形态的 preload 里，经 uTools API 或 Tauri v2 Node sidecar 暴露；只有面板 bridge 由 esbuild 打包。配置解析用 json5 / js-yaml / smol-toml；MCP 工具发现用 `@modelcontextprotocol/sdk`；背景特效用 ogl。

## License

[MIT](LICENSE)
