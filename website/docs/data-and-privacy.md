---
title: 数据与隐私
---

# 数据与隐私

AgentDeck 是一个本地工具。配置、凭据和统计都留在你的机器上，不会上传到任何服务器。

## 数据目录

所有数据在 `~/.ccconfig/`（Windows 为 `%USERPROFILE%\.ccconfig`）：

| 路径 | 内容 |
|---|---|
| `db/` | 配置、供应商主数据、统计汇总，一文档一文件 |
| `crypto.key` | 本机加密密钥 |
| `logs/` | 运行日志，排查问题先看这里 |
| `client.json` | 桌面版客户端偏好 |

目录权限为仅本人可访问。uTools 版与桌面版共用这个目录，所以两边看到的是同一份数据。

卸载应用不会自动删除这个目录。彻底清除时手动删掉；删除前先备份 `db/`。

## API Key 怎么保存

- 通用配置里的供应商 Key、Claude Code 配置的 Key、订阅凭证，都加密后写入本地库。
- 加密密钥在本机单独生成，文件权限 0600（仅本人可读写），不进入跨设备同步。
- 明文 Key 只在两种时候离开磁盘：写进 agent 自己的配置文件（部分 CLI 要求明文），或导出配置字符串。

::: warning 导出字符串是明文
「导出」生成的字符串包含明文 API Key，用于在设备之间搬运配置。不要分享、不要上传、不要贴进任何在线服务。导入完成后删除这段文本。
:::

**下发到 agent 后的 Key** 由各 CLI 自己管理。部分应用（Codex、Kimi、MiniMax、Hermes、Qoder、ZCode、Grok、Cline）要求配置文件里是明文。AgentDeck 写入时会把文件权限设为仅本人可读，但这份副本不受 AgentDeck 的加密保护。

## 订阅用量会读什么

只有你启用订阅用量并添加订阅后，才会读取凭证。

### 浏览器 Cookie

Cookie 型订阅（目前是 Open Design）会扫描本机浏览器的 Cookie 数据库，找到该订阅站点的会话 Cookie 后解密：

- **Chromium 系**：Chrome、Edge、Brave、Chromium、Vivaldi、Arc、ego lite、Quark、QQ 浏览器等。不在内置清单里的 Chromium 系浏览器会被自动发现。
- **Firefox**：读取 profile 里的 Cookie 库。
- **Safari**：读取 macOS 的 Cookie 文件。

macOS 上解密需要系统钥匙串里的 Safe Storage 密钥，第一次会弹出授权框。不点允许，读取就会中止。

只按订阅站点声明的主机名和 Cookie 名称查询，只解密命中的那一条，不读取其他网站的任何 Cookie。

### API Key

OpenCode Go 与 Command Code 只使用你粘贴的 API Key，不读浏览器、也不读这两个 CLI 自己的配置文件。

### 会发往哪里

凭证只发送到对应服务的官方域名：

| 服务 | 域名 |
|---|---|
| Open Design | `open-design.ai`、`amr-api.open-design.ai` |
| OpenCode Go | `opencode.ai` |
| Command Code | `api.commandcode.ai` |

不会发送到 AgentDeck 的服务器，也不会提供给任何模型供应商。通用配置的自动关联只记录供应商名称，每次刷新实时读取那里的 Key，不复制凭证。

## 怎么关闭

- **关闭功能**：设置 → 通用 → 订阅用量。关闭后不再读取浏览器 Cookie，也不再调用用量接口。
- **删除单条订阅**：通用配置 → 订阅，删除时已保存的凭证一并清除。
- **删掉全部**：删除 `~/.ccconfig/db/` 里对应文件，或直接删除整个数据目录（会丢失所有配置和统计）。

## 跨设备同步

uTools 版会通过 uTools 的数据同步把一部分文档同步到其他设备。同步前会做脱敏：

- 清空供应商的 API Key。
- 清空 MCP 的 `env` 与 `headers`。
- 清空供应商与模型的请求头。
- 清空 Claude 配置里的 Key 和额外字段。

从云端拉回时，如果对方的值是空的，不会覆盖本机已有的凭证。

同步的范围只有「可移植」的配置：供应商与模型清单、通用 MCP 主档、Claude 配置方案、分组顺序、自定义字段名。统计、网关配置、订阅、Skill 场景、外观、语言、Agent 显隐都只留本机。

桌面版不参与 uTools 同步。

## 网络请求

除订阅用量和 Skill 安装外，AgentDeck 自身只在你主动操作时联网：

| 场景 | 目标 |
|---|---|
| 从 SkillHub / 魔搭安装 Skill | 对应站点的下载接口 |
| 从 skills.sh 安装 | 官方 CLI，由它自己下载 |
| 测试供应商连接、拉取模型列表 | 你填写的 Base URL |
| 检查桌面版更新 | GitHub Release |
| MCP 工具发现 | 你配置的 MCP 服务器 |

出站请求会校验目标地址，拒绝指向云元数据、链路本地和保留地址的连接。你填写的模型服务如果在本机或内网，这类请求会正常放行。

## 相关阅读

- [使用统计与订阅](./usage)
- [通用配置](./common-config)
- [安装](./install)
