# uTools 2.3.11 审核整改记录

## 审核结论

- 必须整改：导出宣称加密但实际为可逆字符替换，且字符串含明文 API Key。
- 本次采用简单方案：保留现有配置字符串格式，删除“加密”表述，导出前明确展示“包含明文 API Key，请勿分享或上传”。
- 自查结论：源码与 `dist/` 中导出入口均已有风险确认；按官方 `utools-plugin-selfcheck` 标准，本轮必修项已闭环。

## 已处理

1. Claude、通用库、OpenCode 三个导出入口均改为风险确认弹窗，确认后才复制。
2. 中英文案统一说明导出字符串包含明文 API Key，并禁止分享、上传或公开。
3. README 删除“加密字符串 / JSON 文件导入导出”的旧宣称，改为“配置字符串（含明文 API Key）”。
4. 插件组件详情路径限制在 `CLAUDE_CONFIG_DIR/plugins`（默认 `~/.claude/plugins`）内。
5. 通用 MCP 自定义目标只接受预置路径或系统文件选择器短时授权路径。
6. TDesign 构建期默认关闭图标 CDN；HTML 禁止浏览器自动识别导出长串。
7. 订阅用量在设置页首次启用前展示 Cookie / Keychain 隐私说明并取得同意。
8. 新增 `scripts/check-utools-release.mjs`，发版门禁检查自检 skill、导出文案和 `dist/` 风险提示。

## 仍属建议整改

- preload 仍承载较多业务逻辑，暂未拆到前端或独立 worker。
- 本地 API Key / 订阅 Cookie 仍沿用固定源码盐派生的 AES-256-CBC 兼容格式，尚未升级到用户口令或系统钥匙串派生。
- 通用供应商等可移植文档仍会镜像到 `utools.db` 随账号同步。

## 发版要求

每次 Release 必须新开子代理，只读使用 `.agents/skills/utools-plugin-selfcheck/SKILL.md` 审查最新 `dist/`；报告有「必须整改」即停止发版，不复用上一版结论。
