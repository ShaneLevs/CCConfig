---
title: 安装
---

# 安装

两种发行形态独立安装，可以同时装在同一台机器上。

## uTools 插件

1. 安装 [uTools](https://u.tools/)（macOS / Windows）。
2. 在插件商店搜索 **AgentDeck**，点击安装。
3. 在 uTools 输入框输入 `AgentDeck`（或 `通用配置`）打开。

插件随 uTools 启动，关闭 uTools 后插件停止，网关也随之停止。

## 桌面应用

从 [Releases](https://github.com/ShaneLevs/AgentDeck/releases) 下载对应平台的安装包：

| 平台 | 文件 |
|---|---|
| macOS | `AgentDeck_<版本>_<arch>.dmg` |
| Windows | `AgentDeck_<版本>_x64-setup.exe` |

也可以从源码本地构建，见[开发与构建](./development)。

安装包未做代码签名：

- macOS 首次打开可能提示「无法验证开发者」，在「系统设置 → 隐私与安全性」里点「仍要打开」。
- Windows 的 SmartScreen 会提示「已保护你的电脑」，点「更多信息 → 仍要运行」。这是未签名安装包的常规提示。

### Node.js 是外部依赖

桌面版直接复用本机已安装的 Node.js 运行本地服务，**不内置运行时**。请先确认：

```bash
node --version
# 需要 v18 或更高
```

没有 Node.js 时，应用会停在引导页并提示安装。引导页同时给出排查入口和日志路径。

### 找不到 Node 时

通过 nvm、fnm、volta 安装的 Node 通常不在 Finder / 开始菜单的系统 PATH 里。启动应用前显式指定路径：

```bash
# macOS
CCCONFIG_NODE=$(which node) open -a AgentDeck
```

```powershell
# Windows PowerShell
$env:CCCONFIG_NODE = (Get-Command node).Source
& "C:\Path\To\AgentDeck.exe"
```

需要长期生效时，把变量写进 shell 配置（macOS）或用户环境变量（Windows）。

## 自动更新

桌面版在「设置 → 关于」检查更新，发现新版本后自动下载，完成后显示「重启并安装」。

更新清单来自 GitHub Release：

```text
https://github.com/ShaneLevs/AgentDeck/releases/latest/download/latest.json
```

没有配置签名密钥的版本只发布普通安装包，此时需要重新下载安装。版本号只增不减，不会覆盖已发布的资产。

## 数据目录

两种形态共用 `~/.ccconfig/`（Windows 为 `%USERPROFILE%\.ccconfig`）。所以先装插件再装桌面版，配置和统计会直接出现在新界面里。

卸载应用默认保留这个目录。需要彻底清除时手动删除，见[数据与隐私](./data-and-privacy)。

## 相关阅读

- [快速开始](./getting-started)
- [数据与隐私](./data-and-privacy)
- [常见问题](./faq)
