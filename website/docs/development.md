---
title: 开发与构建
---

# 开发与构建

面向想改代码或自己打包的人。技术栈是 Vue 3 + Vite + TDesign Vue Next，配置解析用 json5 / js-yaml / smol-toml。桌面版外壳是 Tauri v2，本地服务跑在你已安装的 Node.js 上。

## 环境

- Node.js ≥ 18（桌面版运行与打包都需要）
- npm
- 打包桌面版还需要 Rust 工具链与 Tauri 的前置依赖

## 常用命令

```bash
npm install

npm run dev          # uTools 插件开发服务器，localhost:5173
npm run build        # uTools 插件产物 → dist/
npm run build:app    # 桌面版前端 → dist-app/，同时准备本地服务资源
npm run tauri:dev    # 桌面版开发模式
npm run tauri:build  # 桌面版安装包 → release/
```

`tauri:build` 在当前平台产出 dmg（macOS）或 NSIS 安装包（Windows），构建完成后会复制一份到仓库根的 `release/`。原始产物仍在 `src-tauri/target/release/bundle/` 下。

## 一套代码两个发行版

- `src/`、`shared/i18n/`、`public/preload/` 两个发行版共用。
- `public/plugin.json` 只给 uTools。
- `src-tauri/`、`desktop/` 只给桌面版。

唯一的构建分叉点是 `vite.config.js` 里的 `IS_APP` 标志。新增任何只在一边存在的 API 调用时，必须同步补齐另一边的实现，否则构建能过、运行时报错。

## 检查

```bash
npm run version:check   # 五处版本号是否一致
npm run i18n:check      # 中英文案 key 与占位符是否对齐
npm run routes:check    # 新增应用的路由是否接全
npm run services:check  # 服务接口与静态允许清单是否一致
npm test                # 全部冒烟测试
```

`build` 与 `build:app` 会先跑前四项检查，任何一项失败都中止构建。

## 文档站

站点在 `website/`，用 VitePress。从仓库根目录：

```bash
npm run web:dev      # 本地预览，localhost:5174
npm run web:build    # 构建静态站点
npm run web:preview  # 预览构建产物
```

中文页面在 `website/docs/`，英文在 `website/en/docs/`。两侧文件名一一对应，sidebar 配置在 `website/.vitepress/config.mjs`。构建会检查站内死链，相对路径写错会直接失败。

## 架构文档在哪

用户文档之外，仓库里还有两份给贡献者看的材料：

| 文件 | 内容 |
|---|---|
| [`AGENTS.md`](https://github.com/ShaneLevs/AgentDeck/blob/main/AGENTS.md) | 目录职责、双发行硬约束、各应用的写入纪律、发版流程 |
| [`docs/architecture.md`](https://github.com/ShaneLevs/AgentDeck/blob/main/docs/architecture.md) | 逐应用的数据流、字段语义、网关与订阅的实现细节 |

改任何一个 agent 的写入逻辑之前，先读对应章节。里面记录了字段级的兼容要求和踩过的坑。

## 发版

维护者流程：

```bash
npm run bump -- X.Y.Z   # 同步五处版本号
npm run version:check
npm test
npm run build
git tag vX.Y.Z && git push origin vX.Y.Z
gh release create vX.Y.Z --generate-notes
```

tag 必须等于 `v` 加 `package.json` 里的版本号。发布正式 Release 后 CI 会构建 macOS 与 Windows 安装包并上传，同时生成自动更新用的清单。uTools 插件的 `dist/` 仍需手动上传。

## 参与贡献

- Bug 与功能建议走 [Issues](https://github.com/ShaneLevs/AgentDeck/issues)。
- 提交前跑一遍 `npm test` 与 `npm run build`。
- 提交信息用 `feat:` / `fix:` / `docs:` / `refactor:` 前缀，后接简短描述。

## 相关阅读

- [支持的应用](./agents)
- [数据与隐私](./data-and-privacy)
- [常见问题](./faq)
