---
title: 快速开始
---

# 快速开始

第一次打开时，目标是把一个供应商的模型写进一个 agent 的配置，然后回到终端确认它真的生效。大约需要三分钟。

## 1. 打开 AgentDeck

**uTools 版**：在 uTools 输入框里输入关键词进入对应应用。

| 关键词 | 打开 |
|---|---|
| `AgentDeck` / `通用配置` | 通用配置 |
| `Claude Code配置` | Claude Code |
| `Codex配置` | Codex |
| `Grok Build配置` | Grok Build |
| `Command Code配置` | Command Code |

其余应用的关键词是「应用名 + 配置」，例如 `OpenCode配置`、`Pi Agents配置`、`omp配置`。

**桌面版**：从启动台或开始菜单打开，默认进入「通用配置」。窗口左侧是应用列表，点一下即可切换；关闭窗口会隐藏到菜单栏 / 系统托盘，网关继续运行。

## 2. 选择要配置的应用

在切换器里选中目标应用。每个应用顶部有自己的页签，常见的是「配置」「MCP」「Skill / 插件」「统计」，按该应用实际支持的能力显示。

示例：Claude Code 有配置切换、MCP、Skill、插件管理、使用统计五个页签；Codex 只有配置和统计。

## 3. 添加供应商

进入**通用配置 → 配置**，点右上角「添加供应商」。

1. 在「从 models.dev 预填」里搜索供应商名，例如 `openai`、`deepseek`、`siliconflow`。名称、Base URL 和协议会自动填好。
2. 补上 API Key。留空也可以，之后再填。
3. 确认 **API 类型**：OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Generative AI。

供应商和模型是跨 agent 的共享主数据，配一次就能给多个 agent 用。每填完一个字段，失焦时会尝试匹配内置模型预设，自动补齐上下文窗口、价格和推理档位。

## 4. 添加模型

在供应商卡片里点「添加模型」，填写模型 ID（例如 `gpt-5-codex`、`claude-sonnet-4-5`）。

需要一次加很多时用「批量添加」：按模型 ID 过滤、勾选、确认，重复的 ID 会自动跳过。

模型条目里的元数据都是可选的。填了上下文窗口和最大输出，下发到 agent 时会一并写入；不填就沿用 agent 自己的默认值。

## 5. 下发到 Agent

点「下发到 Agent」，选择供应商与模型（勾选供应商等于全选它的模型），再勾选目标 agent。

::: tip 协议限制
Claude Code 只接受 Anthropic Messages 协议的供应商；Codex 只写 Responses provider；Cline 只支持 OpenAI Chat Completions。Google Generative AI 由 OpenCode、Pi、omp、Reasonix、Kimi Code、DSH 原生支持，其余应用需要换成兼容协议或走网关。
:::

下发是合并语义：只写本次选中的供应商和模型，agent 里原有的其他条目保持不变。界面上会逐个应用显示成功或失败。

## 6. 回到终端验证

打开一个**新**终端窗口，运行该 agent 的会话。多数 CLI 在启动时读取配置，已经开着的会话不会重新加载。

验证方式举例：

- Claude Code：运行 `claude`，在会话里查看当前模型和 API 端点是否与刚下发的一致。
- Codex：运行 `codex`，看模型选择器里是否出现刚下发的模型。
- 通用检查：让 agent 回一句话，确认没有 401 / 404。

如果没生效，先看[常见问题](./faq)里的「改完配置 agent 没生效」。

## 接下来可以做什么

- 在应用自己的「配置」页直接读写该应用的配置文件，Claude Code 还能保存多套方案并一键切换。
- 在「网关」页起一个本地端点，让多个 agent 共用一个供应商池，见[本地网关](./gateway)。
- 把常用的 MCP 服务器收进通用配置，按机器开关镜像到本地 JSON，见[MCP 管理](./mcp)。
- 装几个 Skill，或者接上订阅用量看额度，见[Skill 与插件](./skills)与[使用统计与订阅](./usage)。

## 相关阅读

- [安装](./install)
- [供应商与模型](./providers)
- [支持的应用](./agents)
