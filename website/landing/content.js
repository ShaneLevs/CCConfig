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
    tagline: '一个窗口管十五个 AI 编程 CLI',
    repo: REPO,
    releases: RELEASES,
    license: 'MIT License',
  },
  hero: {
    lead: 'Claude Code 把配置写在 settings.json，Codex 写在 config.toml，Cline 写在 providers.json。AgentDeck 改的就是这些文件，重新启动 CLI 后生效。',
    primary: { label: '下载桌面版', href: RELEASES, external: true },
    secondary: { label: '阅读文档', href: '/docs/' },
    facts: ['macOS · Windows · uTools', '数据留在本机', 'MIT License'],
    ringLabel: '支持的应用',
    listSeparator: '、',
  },
  sections: {
    manifest: {
      eyebrow: '功能',
      title: '每个功能改的是哪个文件',
      lead: '只改认识的键，其余原样写回。',
    },
    agents: {
      eyebrow: '支持的应用',
      title: '十五个 AI 编程 CLI',
      lead: '每个应用用自己的配置文件。有的支持 MCP 和 Skill，有的只能改供应商，对照表按实际情况列。',
    },
    shapes: {
      eyebrow: '两种装法',
      title: 'uTools 插件，或桌面应用',
      lead: '两个版本读同一个本机数据库。先装哪个都行，后来补另一个也能看到之前的配置。',
    },
    privacy: {
      eyebrow: '隐私',
      title: '配置和 Key 都存在本机',
      lead: '没有账号，也不中转模型请求。',
    },
    cta: {
      title: '选一个装上',
      lead: '桌面版从 Releases 下载；uTools 版在插件商店搜索 AgentDeck。',
    },
  },
  manifest: {
    rows: [
      {
        id: 'providers',
        name: '供应商与模型',
        mono: '~/.codex/config.toml',
        desc: '四类协议，Key 加密保存。改完可以下发到多个应用。',
        href: '/docs/providers',
      },
      {
        id: 'gateway',
        name: '本地网关',
        mono: '127.0.0.1:17877',
        desc: '同时收 Anthropic 和 OpenAI 两种请求，跨协议自动转换，流式照常。',
        href: '/docs/gateway',
      },
      {
        id: 'mcp',
        name: 'MCP 服务器',
        mono: '~/.claude.json',
        desc: '每个应用单独配置，存好之后可以拉一次工具清单确认连得上。',
        href: '/docs/mcp',
      },
      {
        id: 'skills',
        name: 'Skill 与插件',
        mono: '~/.agents/skills',
        desc: '从三个来源安装。禁用时把目录挪进同级的 .disabled，文件不动。',
        href: '/docs/skills',
      },
      {
        id: 'usage',
        name: '使用统计',
        mono: '~/.codex/sessions',
        desc: '读各应用自己记的会话日志，算 Token 用量，不需要额外上报。',
        href: '/docs/usage',
      },
      {
        id: 'subscription',
        name: '订阅用量',
        mono: '5 小时 / 周 / 月',
        desc: '三家服务的额度与重置时间。已经配好的供应商会自动关联。',
        href: '/docs/usage',
      },
    ],
  },
  agentsFooter: { label: '完整对照表', href: '/docs/agents' },
  shapes: [
    {
      id: 'utools',
      name: 'uTools 插件',
      badge: '轻量 · 随手唤起',
      desc: '敲关键词唤起，改完关掉，不占额外窗口。',
      specs: [
        { k: '唤起', v: 'uTools 关键词' },
        { k: '网关', v: '随 uTools 启停' },
        { k: '安装', v: '插件商店' },
      ],
      fit: '适合：uTools 常开，只想顺手改一段配置。',
    },
    {
      id: 'desktop',
      name: '桌面应用',
      badge: 'macOS · Windows',
      desc: '独立窗口，托盘常驻。关掉窗口，本地网关还在跑。',
      specs: [
        { k: '唤起', v: '独立窗口 + 托盘' },
        { k: '网关', v: '关窗后继续运行' },
        { k: '安装', v: 'dmg / setup exe' },
      ],
      fit: '适合：长时间开着网关，想在托盘里看额度。',
    },
  ],
  shapesFooter: { label: '安装方式与系统要求', href: '/docs/install' },
  privacy: {
    points: [
      {
        title: '数据留在本机',
        desc: '配置、统计和订阅额度都写在 ~/.ccconfig/，一个文档一个 JSON 文件。',
      },
      {
        title: 'Key 加密保存',
        desc: 'API Key 加密后落盘，密钥文件只有本账号能读，也不进跨设备同步。',
      },
      {
        title: '不中转请求',
        desc: '模型请求由各 CLI 自己发出；订阅额度只连对应服务的官方域名。',
      },
    ],
    note: 'uTools 版和桌面版读同一个本机数据库。跨设备同步只传可移植的配置，凭据在同步前清空。',
    link: { label: '数据与隐私细节', href: '/docs/data-and-privacy' },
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
    tagline: 'One window for fifteen AI coding CLIs',
    repo: REPO,
    releases: RELEASES,
    license: 'MIT License',
  },
  hero: {
    lead: 'Claude Code keeps its settings in settings.json, Codex in config.toml, Cline in providers.json. AgentDeck edits those files; the next CLI start picks the change up.',
    primary: { label: 'Download for desktop', href: RELEASES, external: true },
    secondary: { label: 'Read the docs', href: '/en/docs/' },
    facts: ['macOS · Windows · uTools', 'Data stays local', 'MIT License'],
    ringLabel: 'Supported apps',
    listSeparator: ', ',
  },
  sections: {
    manifest: {
      eyebrow: 'Features',
      title: 'Each feature, and where it lands',
      lead: 'Only known keys are changed; everything else is written back as it was.',
    },
    agents: {
      eyebrow: 'Supported apps',
      title: 'Fifteen AI coding CLIs',
      lead: 'Each app has its own config files. Some support MCP and skills, some only providers; the table lists what each one really has.',
    },
    shapes: {
      eyebrow: 'Two ways to install',
      title: 'A uTools plugin, or a desktop app',
      lead: 'Both read the same local database. Install one first, add the other later, and the config is already there.',
    },
    privacy: {
      eyebrow: 'Privacy',
      title: 'Config and keys stay on this machine',
      lead: 'No account, and no relay for model requests.',
    },
    cta: {
      title: 'Pick one and install it',
      lead: 'Get the desktop app from Releases, or search for AgentDeck in the uTools plugin store.',
    },
  },
  manifest: {
    rows: [
      {
        id: 'providers',
        name: 'Providers and models',
        mono: '~/.codex/config.toml',
        desc: 'Four protocols with encrypted keys. Push the result to several apps at once.',        href: '/en/docs/providers',
      },
      {
        id: 'gateway',
        name: 'Local gateway',
        mono: '127.0.0.1:17877',
        desc: 'Accepts Anthropic and OpenAI requests, converts between them, streaming included.',
        href: '/en/docs/gateway',
      },
      {
        id: 'mcp',
        name: 'MCP servers',
        mono: '~/.claude.json',
        desc: 'Configured per app. Pull the tool list once to confirm the server answers.',
        href: '/en/docs/mcp',
      },
      {
        id: 'skills',
        name: 'Skills and plugins',
        mono: '~/.agents/skills',
        desc: 'Install from three sources. Disabling moves the folder into a sibling .disabled, files untouched.',
        href: '/en/docs/skills',
      },
      {
        id: 'usage',
        name: 'Usage',
        mono: '~/.codex/sessions',
        desc: 'Counts tokens from the session logs each app already keeps. Nothing extra is reported.',
        href: '/en/docs/usage',
      },
      {
        id: 'subscription',
        name: 'Subscription quota',
        mono: '5-hour / weekly / monthly',
        desc: 'Remaining quota and reset time for three services. Providers you already set up link automatically.',
        href: '/en/docs/usage',
      },
    ],
  },
  agentsFooter: { label: 'Full capability table', href: '/en/docs/agents' },
  shapes: [
    {
      id: 'utools',
      name: 'uTools plugin',
      badge: 'Lightweight · On demand',
      desc: 'Summon it by keyword, make the change, close it. No extra window.',
      specs: [
        { k: 'Summon', v: 'uTools keyword' },
        { k: 'Gateway', v: 'Stops with uTools' },
        { k: 'Install', v: 'Plugin store' },
      ],
      fit: 'For people who keep uTools open and edit config now and then.',
    },
    {
      id: 'desktop',
      name: 'Desktop app',
      badge: 'macOS · Windows',
      desc: 'Its own window and a tray panel. Close the window and the gateway keeps running.',
      specs: [
        { k: 'Summon', v: 'Window + tray' },
        { k: 'Gateway', v: 'Keeps running' },
        { k: 'Install', v: 'dmg / setup exe' },
      ],
      fit: 'For all-day gateways and quota checks from the tray.',
    },
  ],
  shapesFooter: { label: 'Install steps and requirements', href: '/en/docs/install' },
  privacy: {
    points: [
      {
        title: 'Data stays local',
        desc: 'Config, usage and quota go to ~/.ccconfig/, one JSON file per document.',
      },
      {
        title: 'Keys encrypted',
        desc: 'API keys are encrypted on disk. The key file is readable only by your account and never enters device sync.',
      },
      {
        title: 'No relay',
        desc: 'Each CLI sends its own model requests. Quota checks go straight to the service.',
      },
    ],
    note: 'The uTools and desktop builds read one local database. Device sync carries portable config only, with credentials cleared first.',
    link: { label: 'Data and privacy details', href: '/en/docs/data-and-privacy' },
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
