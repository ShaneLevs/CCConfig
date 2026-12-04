/**
 * 落地页文案（中英两套）与共享的应用清单。
 *
 * `agents` 是共享数据：品牌名、图标与语言无关。
 * 其余文案按语言分组，组件通过 `useData().lang` 选一套。
 * 图标路径不带 base，由调用方用 withBase 拼接。
 *
 * `manifest.rows` 的 `mono` 列写的是该能力真正动到的东西（文件、端点、目录），
 * 这是本页唯一的「产品材料」：换任何别的产品都不成立，所以保留等宽显示。
 */

export const agents = [
  { id: 'claude', name: 'Claude Code', icon: 'icons/icon-claude.png', round: false },
  { id: 'codex', name: 'Codex', icon: 'icons/icon-codex.png', round: false },
  { id: 'opencode', name: 'OpenCode', icon: 'icons/icon-opencode.png', round: true },
  { id: 'pi', name: 'Pi Agent', icon: 'icons/icon-pi.png', round: true },
  { id: 'grok', name: 'Grok Build', icon: 'icons/icon-grok.svg', round: false },
  { id: 'kimi', name: 'Kimi Code', icon: 'icons/icon-kimi.svg', round: false },
  { id: 'omp', name: 'omp', icon: 'icons/icon-omp.svg', round: false },
  { id: 'cline', name: 'Cline', icon: 'icons/icon-cline.svg', round: false },
  { id: 'reasonix', name: 'Reasonix', icon: 'icons/icon-reasonix.png', round: false },
  { id: 'commandcode', name: 'Command Code', icon: 'icons/icon-commandcode.svg', round: false },
  { id: 'minimax', name: 'MiniMax Code', icon: 'icons/icon-minimax.svg', round: false },
  { id: 'hermes', name: 'Hermes', icon: 'icons/icon-hermes.png', round: false },
  { id: 'dsh', name: 'DSH', icon: 'icons/icon-dsh.png', round: false },
  { id: 'qoder', name: 'Qoder', icon: 'icons/icon-qoder.png', round: false },
  { id: 'zcode', name: 'ZCode', icon: 'icons/icon-zcode.png', round: false },
]

const REPO = 'https://github.com/ShaneLevs/AgentDeck'
const RELEASES = `${REPO}/releases`

const zh = {
  brand: {
    name: 'AgentDeck',
    logo: 'icons/logo.png',
    tagline: '一个窗口，十五套配置',
    description:
      '管理 Claude Code、Codex、Cline 等十五个 AI 编程 CLI 的供应商、模型、MCP、Skill、插件与 Token 用量。',
    repo: REPO,
    releases: RELEASES,
    license: 'MIT License',
  },
  more: '了解详情',
  hero: {
    lead: '每个 CLI 都把配置写在自己的目录里，格式和字段各不相同。AgentDeck 读写的仍是这些真实文件，只是把改动收进一个窗口。',
    primary: { label: '下载桌面版', href: RELEASES, external: true },
    secondary: { label: '阅读文档', href: '/docs/' },
    facts: ['macOS · Windows · uTools', '数据留在本机', 'MIT License'],
    ringLabel: '支持的应用',
    listSeparator: '、',
  },
  sections: {
    manifest: {
      eyebrow: '它改什么',
      title: '一个窗口，十五份文件',
      lead: '每项能力都落在真实路径上。AgentDeck 只写自己认识的键，其余内容原样保留。',
    },
    agents: {
      eyebrow: '支持的应用',
      title: '十五个 AI 编程 CLI',
      lead: '每个应用保留自己的配置文件与字段规则，能力按它实际提供的东西取舍。',
    },
    shapes: {
      eyebrow: '两种形态',
      title: 'uTools 插件，或桌面应用',
      lead: '两个发行版共用同一份业务代码与本机数据库，装哪个都能接手另一边的配置。',
    },
    privacy: {
      eyebrow: '隐私',
      title: '配置和 Key 留在你的电脑上',
      lead: '没有账号体系，也不中转模型请求。',
    },
    cta: {
      title: '把配置这件事收进一个窗口',
      lead: '下载桌面版，或在 uTools 插件商店搜索 AgentDeck。',
    },
  },
  manifest: {
    rows: [
      {
        id: 'providers',
        name: '供应商与模型',
        mono: '~/.codex/config.toml',
        desc: '四类协议、加密保存的 Key、批量编辑，一次下发到任意应用。',
        href: '/docs/providers',
      },
      {
        id: 'gateway',
        name: '本地网关',
        mono: '127.0.0.1:17877',
        desc: 'Anthropic 与 OpenAI 两套入站协议，跨协议转换，支持流式。',
        href: '/docs/gateway',
      },
      {
        id: 'mcp',
        name: 'MCP 服务器',
        mono: '~/.claude.json',
        desc: '逐应用配置，按已保存的配置实时拉取工具清单。',
        href: '/docs/mcp',
      },
      {
        id: 'skills',
        name: 'Skill 与插件',
        mono: '~/.agents/skills',
        desc: '三个来源一键安装，同级 .disabled 目录用来启停。',
        href: '/docs/skills',
      },
      {
        id: 'usage',
        name: '使用统计',
        mono: '~/.codex/sessions',
        desc: '从各应用自己的会话记录里汇总 Token，不需要额外上报。',
        href: '/docs/usage',
      },
      {
        id: 'subscription',
        name: '订阅用量',
        mono: '5 小时 / 周 / 月',
        desc: '三家服务的额度与重置时间，和已有供应商自动关联。',
        href: '/docs/usage',
      },
    ],
  },
  agentsFooter: { label: '查看完整能力对照表', href: '/docs/agents' },
  shapes: [
    {
      id: 'utools',
      name: 'uTools 插件',
      badge: '轻量 · 随手唤起',
      desc: '已经常驻 uTools 的话，用关键词唤起，改完即走。',
      specs: [
        { k: '唤起', v: 'uTools 关键词' },
        { k: '网关', v: '随 uTools 启停' },
        { k: '安装', v: '插件商店' },
      ],
      fit: '适合：日常用 uTools 管一切、只想快速改一段配置。',
    },
    {
      id: 'desktop',
      name: '桌面应用',
      badge: 'macOS · Windows',
      desc: '独立窗口与托盘常驻，关掉窗口后本地网关继续运行。',
      specs: [
        { k: '唤起', v: '独立窗口 + 托盘' },
        { k: '网关', v: '关窗后继续运行' },
        { k: '安装', v: 'dmg / setup exe' },
      ],
      fit: '适合：长时间挂网关、要托盘看额度、需要独立窗口。',
    },
  ],
  shapesFooter: { label: '查看安装方式与系统要求', href: '/docs/install' },
  privacy: {
    points: [
      {
        title: '数据留在本机',
        desc: '配置、统计与订阅额度写入 ~/.ccconfig/，一文档一个 JSON 文件，不上传服务器。',
      },
      {
        title: 'Key 本地加密',
        desc: 'API Key 加密保存，密钥文件仅本人可读写，不进入跨设备同步。',
      },
      {
        title: '没有中转',
        desc: '模型请求由各 CLI 自己发出；订阅用量只直连对应服务的官方域名。',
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
    tagline: 'One window, fifteen configs',
    description:
      'Manage providers, models, MCP servers, skills, plugins and token usage for fifteen AI coding CLIs.',
    repo: REPO,
    releases: RELEASES,
    license: 'MIT License',
  },
  more: 'Learn more',
  hero: {
    lead: 'Every CLI writes its config into its own directory, in its own format and field names. AgentDeck still edits those real files; it just gathers the changes into one window.',
    primary: { label: 'Download for desktop', href: RELEASES, external: true },
    secondary: { label: 'Read the docs', href: '/en/docs/' },
    facts: ['macOS · Windows · uTools', 'Data stays local', 'MIT License'],
    ringLabel: 'Supported apps',
    listSeparator: ', ',
  },
  sections: {
    manifest: {
      eyebrow: 'What it touches',
      title: 'One window, fifteen files',
      lead: 'Each capability lands on a real path. AgentDeck writes only the keys it knows and leaves the rest untouched.',
    },
    agents: {
      eyebrow: 'Supported apps',
      title: 'Fifteen AI coding CLIs',
      lead: 'Every app keeps its own config files and field rules. Capabilities follow what each app actually offers.',
    },
    shapes: {
      eyebrow: 'Two builds',
      title: 'A uTools plugin, or a desktop app',
      lead: 'Both builds share the same code and local database, so either one picks up the config from the other.',
    },
    privacy: {
      eyebrow: 'Privacy',
      title: 'Your config and keys stay on your machine',
      lead: 'No account system, and no relay for model requests.',
    },
    cta: {
      title: 'Put config management in one window',
      lead: 'Download the desktop app, or search for AgentDeck in the uTools plugin store.',
    },
  },
  manifest: {
    rows: [
      {
        id: 'providers',
        name: 'Providers and models',
        mono: '~/.codex/config.toml',
        desc: 'Four protocols, encrypted API keys, batch edits, one dispatch to any app.',
        href: '/en/docs/providers',
      },
      {
        id: 'gateway',
        name: 'Local gateway',
        mono: '127.0.0.1:17877',
        desc: 'Anthropic and OpenAI inbound protocols, converted across, streaming included.',
        href: '/en/docs/gateway',
      },
      {
        id: 'mcp',
        name: 'MCP servers',
        mono: '~/.claude.json',
        desc: 'Per-app servers, with the tool list read live from the saved config.',
        href: '/en/docs/mcp',
      },
      {
        id: 'skills',
        name: 'Skills and plugins',
        mono: '~/.agents/skills',
        desc: 'Install from three sources; a sibling .disabled folder turns them on and off.',
        href: '/en/docs/skills',
      },
      {
        id: 'usage',
        name: 'Usage analytics',
        mono: '~/.codex/sessions',
        desc: 'Token counts summed from each app own session logs, with no extra reporting.',
        href: '/en/docs/usage',
      },
      {
        id: 'subscription',
        name: 'Subscription quota',
        mono: '5-hour / weekly / monthly',
        desc: 'Quota and reset times for three services, linked to existing providers.',
        href: '/en/docs/usage',
      },
    ],
  },
  agentsFooter: { label: 'See the full capability matrix', href: '/en/docs/agents' },
  shapes: [
    {
      id: 'utools',
      name: 'uTools plugin',
      badge: 'Lightweight · On demand',
      desc: 'If uTools already runs in the background, summon it by keyword and get back to work.',
      specs: [
        { k: 'Summon', v: 'uTools keyword' },
        { k: 'Gateway', v: 'Stops with uTools' },
        { k: 'Install', v: 'Plugin store' },
      ],
      fit: 'Best for: people who already live in uTools and want a quick config edit.',
    },
    {
      id: 'desktop',
      name: 'Desktop app',
      badge: 'macOS · Windows',
      desc: 'A standalone window plus a tray panel; the gateway keeps running after you close it.',
      specs: [
        { k: 'Summon', v: 'Window + tray' },
        { k: 'Gateway', v: 'Keeps running' },
        { k: 'Install', v: 'dmg / setup exe' },
      ],
      fit: 'Best for: long-running gateways, tray quota checks, a dedicated window.',
    },
  ],
  shapesFooter: { label: 'Install steps and requirements', href: '/en/docs/install' },
  privacy: {
    points: [
      {
        title: 'Data stays local',
        desc: 'Config, usage and quota live in ~/.ccconfig/ as one JSON file per document. Nothing is uploaded.',
      },
      {
        title: 'Keys encrypted locally',
        desc: 'API keys are stored encrypted. The key file is readable only by you and never enters device sync.',
      },
      {
        title: 'No relay',
        desc: 'Each CLI sends its own model requests. Subscription quota talks only to that service official domain.',
      },
    ],
    note: 'The uTools and desktop builds share one local database. Device sync carries portable config only, with credentials stripped first.',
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
