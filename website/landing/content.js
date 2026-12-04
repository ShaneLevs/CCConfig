/**
 * 落地页文案（中英两套）与共享的应用清单。
 *
 * `agents` 是共享数据：品牌名、图标、盘面坐标与语言无关。
 * 其余文案按语言分组，组件通过 `useData().lang` 选一套。
 * 图标路径不带 base，由调用方用 withBase 拼接。
 */

export const agents = [
  { id: 'claude', name: 'Claude Code', icon: 'icons/icon-claude.png', box: 108, tilt: -9, near: 0.06, angle: -1.554, r: 0.4801 },
  { id: 'codex', name: 'Codex', icon: 'icons/icon-codex.png', box: 90, tilt: 8, near: 0.14, angle: -0.9703, r: 0.5121 },
  { id: 'opencode', name: 'OpenCode', icon: 'icons/icon-opencode.png', box: 94, tilt: 11, near: 0.2, angle: -0.5456, r: 0.7435, round: true },
  { id: 'pi', name: 'Pi Agent', icon: 'icons/icon-pi.png', box: 92, tilt: -8, near: 0.32, angle: -0.2267, r: 0.8527, round: true },
  { id: 'grok', name: 'Grok Build', icon: 'icons/icon-grok.svg', box: 106, tilt: 9, near: 0.48, angle: 0.1049, r: 0.9428 },
  { id: 'kimi', name: 'Kimi Code', icon: 'icons/icon-kimi.svg', box: 96, tilt: -10, near: 0.64, angle: 0.4178, r: 0.7384 },
  { id: 'omp', name: 'omp', icon: 'icons/icon-omp.svg', box: 108, tilt: 10, near: 0.82, angle: 0.7739, r: 0.6609 },
  { id: 'cline', name: 'Cline', icon: 'icons/icon-cline.svg', box: 96, tilt: -9, near: 0.9, angle: 1.1761, r: 0.569 },
  { id: 'reasonix', name: 'Reasonix', icon: 'icons/icon-reasonix.png', box: 110, tilt: 12, near: 1, angle: 1.8957, r: 0.497 },
  { id: 'commandcode', name: 'Command Code', icon: 'icons/icon-commandcode.svg', box: 94, tilt: -11, near: 0.94, angle: 2.4033, r: 0.5787 },
  { id: 'minimax', name: 'MiniMax Code', icon: 'icons/icon-minimax.svg', box: 106, tilt: 8, near: 0.86, angle: 2.7607, r: 0.8397 },
  { id: 'hermes', name: 'Hermes', icon: 'icons/icon-hermes.png', box: 94, tilt: -10, near: 0.64, angle: 3.075, r: 0.9236 },
  { id: 'dsh', name: 'DSH', icon: 'icons/icon-dsh.png', box: 96, tilt: 10, near: 0.4, angle: -2.8785, r: 0.88 },
  { id: 'qoder', name: 'Qoder', icon: 'icons/icon-qoder.png', box: 88, tilt: -12, near: 0.24, angle: -2.5591, r: 0.6545 },
  { id: 'zcode', name: 'ZCode', icon: 'icons/icon-zcode.png', box: 100, tilt: 9, near: 0.12, angle: -2.136, r: 0.5466 },
]

const REPO = 'https://github.com/ShaneLevs/AgentDeck'
const RELEASES = `${REPO}/releases`

const zh = {
  brand: {
    name: 'AgentDeck',
    logo: 'icons/logo.png',
    tagline: '一个界面 · 十五个 AI 编程 CLI',
    description:
      '把 Claude Code、Codex、Cline 等十五个 AI 编程 CLI 的供应商、模型、MCP、Skill、插件和 Token 用量收进一个界面。',
    repo: REPO,
    releases: RELEASES,
    license: 'MIT License',
  },
  more: '了解详情',
  hero: {
    eyebrow: 'macOS · Windows · uTools',
    lead: 'Claude Code、Codex、Cline、Grok Build……每个 CLI 一套配置文件。AgentDeck 把它们收进同一个窗口，改供应商不必再手写 TOML / YAML / JSON。',
    primary: { label: '下载桌面版', href: RELEASES, external: true },
    secondary: { label: '阅读文档', href: '/docs/' },
    meta: ['MIT License', '数据留在本机', '无需注册账号'],
  },
  sections: {
    features: {
      eyebrow: '能力概览',
      title: '一个界面，管住十五套配置',
      lead: '供应商与模型是共享的主数据，配置按应用各自落盘；切换、下发、统计都在同一处完成。',
    },
    agents: {
      eyebrow: '支持的应用',
      title: '十五个 AI 编程 CLI，一套操作习惯',
      lead: '每个应用保留自己的配置文件与字段规则，AgentDeck 只读写认识的键，未知字段原样保留。',
    },
    shapes: {
      eyebrow: '两种形态',
      title: '常驻 uTools，或独立桌面应用',
      lead: '两个发行版共用同一份业务代码与本机数据库，装哪个都能接手另一边的配置。',
    },
    privacy: {
      eyebrow: '隐私承诺',
      title: '配置和 Key 都留在你自己的电脑上',
      lead: 'AgentDeck 没有账号体系，也不中转任何模型请求；读写的是本机文件。',
    },
    cta: {
      title: '把配置这件事收进一个窗口',
      lead: '下载桌面版，或直接在 uTools 插件商店搜索 AgentDeck。',
    },
  },
  features: [
    {
      id: 'switch',
      icon: 'switch',
      title: '一键切换配置',
      desc: '十五个 CLI 加「通用配置」，各自独立保存与切换。切换时只改写受管字段，其余内容不动。',
      href: '/docs/providers',
    },
    {
      id: 'providers',
      icon: 'providers',
      title: '供应商与模型主数据',
      desc: '共享的供应商与模型库，支持四类协议，一处维护后一键下发到任意受支持的应用。',
      href: '/docs/providers',
    },
    {
      id: 'gateway',
      icon: 'gateway',
      title: '本地网关',
      desc: '把选中的模型暴露在 127.0.0.1，跨协议自动转换，支持流式响应与模型映射。',
      href: '/docs/gateway',
    },
    {
      id: 'mcp',
      icon: 'mcp',
      title: 'MCP 管理',
      desc: '逐应用维护 MCP Server，按已保存的配置实时拉取工具清单；共享 MCP 可按机器开关镜像写入。',
      href: '/docs/mcp',
    },
    {
      id: 'skills',
      icon: 'skills',
      title: 'Skill 与插件',
      desc: '从 SkillHub、魔搭或 skills.sh 一键安装 Skill，用同级 .disabled 目录启停；插件同样集中管理。',
      href: '/docs/skills',
    },
    {
      id: 'usage',
      icon: 'usage',
      title: '使用统计',
      desc: 'Token 用量、模型分布与贡献墙热力图，按天或按周堆叠，可按模型与 Agent 拆分。',
      href: '/docs/usage',
    },
    {
      id: 'subscription',
      icon: 'subscription',
      title: '订阅用量',
      desc: 'Open Design、OpenCode Go、Command Code 的 5 小时 / 周 / 月额度，与已有供应商自动关联。',
      href: '/docs/usage',
    },
    {
      id: 'common',
      icon: 'common',
      title: '通用配置与导入导出',
      desc: '跨 Agent 的主数据、通用 Skill 与模型下发集中在这里；配置字符串可导入导出。',
      href: '/docs/common-config',
    },
  ],
  agentsFooter: { label: '查看完整配置对照表', href: '/docs/agents' },
  shapes: [
    {
      id: 'utools',
      icon: 'plugin',
      name: 'uTools 插件',
      badge: '轻量 · 随手唤起',
      desc: '已经常驻 uTools 的话，用关键词唤起对应应用，改完即走，不额外占一个窗口。',
      steps: [
        '在 uTools 插件商店搜索 AgentDeck 安装',
        '输入 AgentDeck 或「Claude Code配置」等关键词唤起',
        '首次运行会把 uTools 旧数据导入共享库',
      ],
      fit: '适合：日常用 uTools 管一切、只想快速改一段配置的人。',
    },
    {
      id: 'desktop',
      icon: 'desktop',
      name: '桌面应用',
      badge: 'macOS · Windows',
      desc: '独立窗口与托盘常驻，关掉窗口后本地网关继续运行，订阅额度直接显示在托盘面板。',
      steps: [
        '从 GitHub Releases 下载 dmg 或 setup exe',
        '本机需要先装 Node.js ≥ 18（应用不内置运行时）',
        '启动后进入通用配置，用左侧栏切换应用',
      ],
      fit: '适合：长时间挂网关、要托盘看额度、需要独立窗口的人。',
    },
  ],
  shapesFooter: { label: '查看安装方式与系统要求', href: '/docs/install' },
  privacy: {
    points: [
      {
        icon: 'device',
        title: '数据留在本机',
        desc: '配置、统计与订阅额度写入 ~/.ccconfig/，一文档一个 JSON 文件，不上传任何服务器。',
      },
      {
        icon: 'lock',
        title: 'Key 本地加密',
        desc: 'API Key 加密保存，密钥文件仅本人可读写，不进入 uTools 同步。',
      },
      {
        icon: 'shield',
        title: '没有中转',
        desc: '模型请求由各 CLI 自己发出；订阅用量只直连对应服务的官方域名，不需要注册账号。',
      },
    ],
    note: 'uTools 与桌面版共用同一个本机数据库；跨设备同步只搬运可移植的配置，凭据会先清空。',
    link: { label: '了解数据与隐私细节', href: '/docs/data-and-privacy' },
  },
  footer: {
    links: [
      { label: '文档', href: '/docs/' },
      { label: '支持的应用', href: '/docs/agents' },
      { label: '数据与隐私', href: '/docs/data-and-privacy' },
      { label: 'GitHub', href: REPO, external: true },
      { label: 'Releases', href: RELEASES, external: true },
    ],
    license: 'MIT License',
    note: '数据默认保存在本机',
    nav: '页脚导航',
  },
}

const en = {
  brand: {
    name: 'AgentDeck',
    logo: 'icons/logo.png',
    tagline: 'ONE WINDOW · FIFTEEN AI CODING CLIS',
    description:
      'Manage providers, models, MCP servers, skills, plugins and token usage for fifteen AI coding CLIs from one window.',
    repo: REPO,
    releases: RELEASES,
    license: 'MIT License',
  },
  more: 'Learn more',
  hero: {
    eyebrow: 'macOS · Windows · uTools',
    lead: 'Claude Code, Codex, Cline, Grok Build — every CLI keeps its own config files. AgentDeck gathers them into one window, so changing a provider no longer means hand-editing TOML, YAML or JSON.',
    primary: { label: 'Download for desktop', href: RELEASES, external: true },
    secondary: { label: 'Read the docs', href: '/en/docs/' },
    meta: ['MIT License', 'Data stays local', 'No account needed'],
  },
  sections: {
    features: {
      eyebrow: 'Capabilities',
      title: 'One window for fifteen sets of config',
      lead: 'Providers and models are shared inventory; each app keeps writing its own files. Switching, dispatching and usage all happen in one place.',
    },
    agents: {
      eyebrow: 'Supported apps',
      title: 'Fifteen AI coding CLIs, one set of habits',
      lead: 'Every app keeps its own config files and field rules. AgentDeck reads and writes only the keys it knows and leaves unknown fields untouched.',
    },
    shapes: {
      eyebrow: 'Two distributions',
      title: 'Live in uTools, or run as a desktop app',
      lead: 'Both builds share the same business code and local database, so either one picks up the config from the other.',
    },
    privacy: {
      eyebrow: 'Privacy',
      title: 'Your config and keys stay on your machine',
      lead: 'There is no account system and no relay for model requests. AgentDeck reads and writes local files.',
    },
    cta: {
      title: 'Put config management in one window',
      lead: 'Download the desktop app, or search for AgentDeck in the uTools plugin store.',
    },
  },
  features: [
    {
      id: 'switch',
      icon: 'switch',
      title: 'Switch config in a click',
      desc: 'Fifteen CLIs plus Shared config, each saved and switched independently. A switch rewrites managed fields only.',
      href: '/en/docs/providers',
    },
    {
      id: 'providers',
      icon: 'providers',
      title: 'Provider and model inventory',
      desc: 'A shared provider and model library over four API protocols. Maintain once, dispatch to any supported app.',
      href: '/en/docs/providers',
    },
    {
      id: 'gateway',
      icon: 'gateway',
      title: 'Local gateway',
      desc: 'Expose selected models on 127.0.0.1 with cross-protocol conversion, streaming and model mapping.',
      href: '/en/docs/gateway',
    },
    {
      id: 'mcp',
      icon: 'mcp',
      title: 'MCP servers',
      desc: 'Per-app MCP servers with live tool discovery from the saved config. Shared servers mirror to local JSON files per machine.',
      href: '/en/docs/mcp',
    },
    {
      id: 'skills',
      icon: 'skills',
      title: 'Skills and plugins',
      desc: 'Install skills from SkillHub, ModelScope or skills.sh, enable and disable them via a sibling .disabled folder.',
      href: '/en/docs/skills',
    },
    {
      id: 'usage',
      icon: 'usage',
      title: 'Usage analytics',
      desc: 'Token counts, model distribution and a contribution heatmap, stacked by day or week and split by model or agent.',
      href: '/en/docs/usage',
    },
    {
      id: 'subscription',
      icon: 'subscription',
      title: 'Subscription quota',
      desc: 'Five-hour, weekly and monthly quota for Open Design, OpenCode Go and Command Code, linked to existing providers.',
      href: '/en/docs/usage',
    },
    {
      id: 'common',
      icon: 'common',
      title: 'Shared config and transfer',
      desc: 'Cross-agent inventory, shared skills and model dispatch in one place, with import and export strings.',
      href: '/en/docs/common-config',
    },
  ],
  agentsFooter: { label: 'See the full config matrix', href: '/en/docs/agents' },
  shapes: [
    {
      id: 'utools',
      icon: 'plugin',
      name: 'uTools plugin',
      badge: 'Lightweight · On demand',
      desc: 'If uTools already runs in the background, summon the app by keyword, make the change and get back to work.',
      steps: [
        'Search AgentDeck in the uTools plugin store and install',
        'Type AgentDeck or a keyword such as "Claude Code config"',
        'First run imports existing uTools data into the shared store',
      ],
      fit: 'Best for: people who already live in uTools and want a quick config edit.',
    },
    {
      id: 'desktop',
      icon: 'desktop',
      name: 'Desktop app',
      badge: 'macOS · Windows',
      desc: 'A standalone window plus a tray panel. The local gateway keeps running after you close the window.',
      steps: [
        'Download the dmg or setup exe from GitHub Releases',
        'Install Node.js 18 or newer first; no runtime is bundled',
        'It opens on Shared config; switch apps from the left rail',
      ],
      fit: 'Best for: long-running gateways, tray quota checks and a dedicated window.',
    },
  ],
  shapesFooter: { label: 'Install steps and requirements', href: '/en/docs/install' },
  privacy: {
    points: [
      {
        icon: 'device',
        title: 'Data stays local',
        desc: 'Config, usage and quota live in ~/.ccconfig/ as one JSON file per document. Nothing is uploaded.',
      },
      {
        icon: 'lock',
        title: 'Keys encrypted locally',
        desc: 'API keys are stored encrypted. The key file is readable only by you and never enters uTools sync.',
      },
      {
        icon: 'shield',
        title: 'No relay',
        desc: 'Each CLI sends its own model requests. Subscription quota talks only to that service official domain.',
      },
    ],
    note: 'The uTools and desktop builds share one local database. Cross-device sync carries portable config only, with credentials stripped first.',
    link: { label: 'Read the data and privacy details', href: '/en/docs/data-and-privacy' },
  },
  footer: {
    links: [
      { label: 'Docs', href: '/en/docs/' },
      { label: 'Supported apps', href: '/en/docs/agents' },
      { label: 'Data and privacy', href: '/en/docs/data-and-privacy' },
      { label: 'GitHub', href: REPO, external: true },
      { label: 'Releases', href: RELEASES, external: true },
    ],
    license: 'MIT License',
    note: 'Your data stays on your machine',
    nav: 'Footer',
  },
}

export const landingContent = (lang) => (String(lang || '').startsWith('en') ? en : zh)
