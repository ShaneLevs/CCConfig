---
title: Skill 与插件
---

# Skill 与插件

Skill 是一份带 `SKILL.md` 的指令包，给 agent 增加可复用的工作方式。插件是各 CLI 自己的扩展机制，形态因应用而异。

## 通用 Skill

「通用配置 → Skill」管理 `~/.agents/skills` 下的 Skill。这是多个 CLI 共享的目录约定，放进去的 Skill 对所有读取该目录的 agent 可见。

### 安装

点「安装 Skill」，输入框接受三种输入：

| 输入 | 示例 |
|---|---|
| SkillHub 详情页链接 | `https://skillhub.cn/skills/<技能名>` |
| 魔搭社区链接 | `https://modelscope.cn/skills/@<作者>/<技能名>` |
| skills.sh 详情页链接 | `https://skills.sh/<owner>/<repo>/<skillId>` |
| `npx skills add` 命令 | `npx skills add owner/repo --skill name` |

前两种由内置的下载流程处理，直接解压到目标目录。后两种调用 skills.sh 官方 CLI 安装，固定写到 `~/.agents/skills`；这条路径会先校验 Node 版本（CLI 要求 Node ≥ 22.20.0）。目标目录已存在时会询问是否覆盖安装。

也可以在 uTools 输入框直接粘贴链接或命令，会跳到同一个安装弹窗。`pi install <包名>` 则打开 Pi 扩展安装。

### 启停与停用目录

- 启用 / 禁用是**物理移动**：启用的在 `~/.agents/skills/<名字>`，停用的移到与 skills 根目录同级的 `.disabled/`。
- 停用目录放在同级而不是根目录内，因为有些 agent 会递归扫描根目录，把停用的 Skill 当成可用的。
- 卸载会删除条目本身；如果这个条目是软链接，只删链接，不动目标目录。
- 软链接挂进来的 Skill 会被正常识别和启停。

### 场景

场景让你按场合切换 Skill 组合，例如「写作」「前端开发」。

- 每个场景绑定一组 Skill。切到某个场景时，绑定的放进 `~/.agents/skills`，其余移入 `.disabled/`。
- 场景按机器保存，不同设备的组合互不影响。
- 某个绑定的 Skill 尚未安装时记为缺失；安装完成后会自动补启用。
- 逐个勾选 Skill 会同步更新当前场景的绑定；删除 Skill 会从所有场景里清理。

## Claude Code 插件

「Claude Code → 插件」管理 Marketplace 仓库与插件。

- 添加仓库：GitHub URL、`owner/repo` 简写，或本地路径。
- 已安装的插件可以启用、禁用、更新、卸载。
- 「浏览插件」按仓库列出可用插件，可按名称、描述或标签搜索。

插件目录是 `CLAUDE_CONFIG_DIR/plugins`，未设置该环境变量时用 `~/.claude/plugins`。

## OpenCode 插件

「OpenCode → 插件」编辑 `opencode.json` 的 `plugin` 数组。

- 添加时填 npm 包名，例如 `@scope/opencode-plugin`。
- 卸载会从数组里移除对应条目。
- 数组里手工写的其他条目原样保留。

## Pi Agent 扩展

「Pi Agent → 插件」管理 Pi 的扩展包。

- 支持 npm 包名或带前缀的写法，例如 `npm:@scope/pi-extension`。
- 「一键更新」执行 `pi update --extensions`，更新全部已安装扩展。
- 「浏览市场」列出可安装的包。

Pi 的 Skill 来自已安装扩展包，在「Skill」页签只读展示，不能单独启停。

## 其他应用的 Skill

| 应用 | 目录 |
|---|---|
| Claude Code | `~/.claude/skills` + 项目级 `.claude/skills` |
| OpenCode | `~/.config/opencode/skills` |
| Grok Build | `~/.grok/skills` |
| Cline | `~/.cline/skills`（也识别 `~/.agents/skills`） |
| Command Code | `~/.commandcode/skills` |

这些目录的启停同样使用 skills 根目录同级的 `.disabled/`。Claude Code 还支持把项目级 Skill 转移到用户目录。

## 相关阅读

- [MCP 管理](./mcp)
- [通用配置](./common-config)
- [支持的应用](./agents)
