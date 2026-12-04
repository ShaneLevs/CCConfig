---
title: 概览
---

# AgentDeck 文档

AgentDeck 在一个窗口里改十五个 AI 编程 CLI 的配置：供应商、模型、MCP 服务器、Skill、插件，也能看 Token 用量。换供应商点一下，不用翻 TOML、YAML 或 JSON。

两种发行形态：uTools 插件，以及 macOS / Windows 桌面应用。共用同一套代码和数据目录，装哪一个都能用。

## 它解决什么问题

这些 CLI 各自把配置写在各自目录里，格式、字段和认证方式都不同。换个供应商通常要改三四个文件，还得记住哪个字段不能丢。

AgentDeck 做三件事：

- 供应商和模型存一份共享主数据，填一次就能下发到任意受支持的 agent。
- 按应用读写真实配置文件，只改自己认识的字段，其余原样写回。
- 把 MCP、Skill、插件和用量统计放进同一个窗口。

## 能力清单

| 能力 | 说明 | 文档 |
|---|---|---|
| 供应商与模型 | 四类协议、Key 加密保存、批量编辑、导入导出、下发到多个应用 | [供应商与模型](./providers) |
| 本地网关 | 在 `127.0.0.1` 上提供 OpenAI / Anthropic 兼容端点，跨协议转换 | [本地网关](./gateway) |
| MCP 管理 | 按应用配置服务器，可实时拉取工具清单 | [MCP 管理](./mcp) |
| Skill 与插件 | 从 SkillHub、魔搭、skills.sh 安装；Marketplace、plugin、extension | [Skill 与插件](./skills) |
| 使用统计 | Token 用量、模型分布、贡献墙热力图 | [使用统计与订阅](./usage) |
| 订阅用量 | Open Design、OpenCode Go、Command Code 的额度查询 | [使用统计与订阅](./usage) |
| 通用配置 | 跨 agent 的主数据、通用 MCP 与 Skill、网关、订阅 | [通用配置](./common-config) |

## 支持的应用

共十五个：Claude Code、OpenCode、Pi Agent、omp、Reasonix、Codex、Kimi Code、MiniMax Code、Qoder、ZCode、Hermes、DSH、Grok Build、Cline、Command Code。

各自支持配置、MCP、Skill、插件、统计中的一部分。完整对照表在[支持的应用](./agents)。

## 两种发行形态

- **uTools 插件**：在 uTools 插件商店搜索 **AgentDeck**，装好后用关键词唤起。
- **桌面应用**：从 [Releases](https://github.com/ShaneLevs/AgentDeck/releases) 下载 dmg 或 setup exe，启动后进入「通用配置」，用左侧栏切换应用。

两种可以同时装在同一台机器上，共用 `~/.ccconfig/` 里的数据。安装细节见[安装](./install)。

## 隐私

- 配置、Key、统计都保存在本机，不上传服务器。
- API Key 加密后落盘，密钥文件只有当前用户能读。
- 订阅用量只使用订阅站点的会话 Cookie 或你粘贴的 API Key，只连对应服务的官方域名。
- 关掉订阅用量后，不再读浏览器 Cookie，也不再调用量接口。

完整说明见[数据与隐私](./data-and-privacy)。

## 相关阅读

- [快速开始](./getting-started)
- [常见问题](./faq)
- [开发与构建](./development)
