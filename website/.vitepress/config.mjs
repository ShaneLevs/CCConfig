import { defineConfig } from 'vitepress'

// 站点部署在 GitHub Pages 的项目路径下：https://shanelevs.github.io/AgentDeck/
// 换自定义域名时把 BASE 改成 '/'（同时加 website/public/CNAME）。
const BASE = '/AgentDeck/'
const REPO = 'https://github.com/ShaneLevs/AgentDeck'

const zh = {
  label: '简体中文',
  lang: 'zh-CN',
  title: 'AgentDeck',
  description: '一个界面管理十五个 AI 编程 CLI 的供应商、模型、MCP、Skill、插件与 Token 用量。',
  themeConfig: {
    nav: [
      { text: '指南', link: '/docs/', activeMatch: '/docs/' },
      { text: '应用', link: '/docs/agents' },
      { text: '下载', link: '/docs/install' },
      { text: 'GitHub', link: REPO },
    ],
    sidebar: {
      '/docs/': [
        {
          text: '开始',
          items: [
            { text: '概览', link: '/docs/' },
            { text: '快速开始', link: '/docs/getting-started' },
            { text: '安装', link: '/docs/install' },
          ],
        },
        {
          text: '核心功能',
          items: [
            { text: '供应商与模型', link: '/docs/providers' },
            { text: '本地网关', link: '/docs/gateway' },
            { text: 'MCP 管理', link: '/docs/mcp' },
            { text: 'Skill 与插件', link: '/docs/skills' },
            { text: '使用统计与订阅', link: '/docs/usage' },
            { text: '通用配置', link: '/docs/common-config' },
          ],
        },
        {
          text: '参考',
          items: [
            { text: '支持的应用', link: '/docs/agents' },
            { text: '数据与隐私', link: '/docs/data-and-privacy' },
            { text: '常见问题', link: '/docs/faq' },
            { text: '开发与构建', link: '/docs/development' },
          ],
        },
      ],
    },
    footer: {
      message: 'MIT License · 数据默认保存在本机',
      copyright: 'Copyright © AgentDeck',
    },
    docFooter: { prev: '上一页', next: '下一页' },
    outline: { label: '本页目录', level: [2, 3] },
    lastUpdated: { text: '最后更新' },
    darkModeSwitchLabel: '外观',
    sidebarMenuLabel: '目录',
    returnToTopLabel: '回到顶部',
    langMenuLabel: '切换语言',
    notFound: {
      title: '页面不存在',
      quote: '链接可能已经变了，回到文档首页看看。',
      linkLabel: '返回首页',
      linkText: '回到文档',
    },
  },
}

const en = {
  label: 'English',
  lang: 'en-US',
  link: '/en/',
  title: 'AgentDeck',
  description:
    'One desktop app to manage providers, models, MCP servers, skills, plugins and token usage for fifteen AI coding CLIs.',
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/en/docs/', activeMatch: '/en/docs/' },
      { text: 'Apps', link: '/en/docs/agents' },
      { text: 'Download', link: '/en/docs/install' },
      { text: 'GitHub', link: REPO },
    ],
    sidebar: {
      '/en/docs/': [
        {
          text: 'Get started',
          items: [
            { text: 'Overview', link: '/en/docs/' },
            { text: 'Quick start', link: '/en/docs/getting-started' },
            { text: 'Install', link: '/en/docs/install' },
          ],
        },
        {
          text: 'Features',
          items: [
            { text: 'Providers and models', link: '/en/docs/providers' },
            { text: 'Local gateway', link: '/en/docs/gateway' },
            { text: 'MCP servers', link: '/en/docs/mcp' },
            { text: 'Skills and plugins', link: '/en/docs/skills' },
            { text: 'Usage and subscriptions', link: '/en/docs/usage' },
            { text: 'Shared config', link: '/en/docs/common-config' },
          ],
        },
        {
          text: 'Reference',
          items: [
            { text: 'Supported apps', link: '/en/docs/agents' },
            { text: 'Data and privacy', link: '/en/docs/data-and-privacy' },
            { text: 'FAQ', link: '/en/docs/faq' },
            { text: 'Development', link: '/en/docs/development' },
          ],
        },
      ],
    },
    footer: {
      message: 'MIT License · Your data stays on your machine',
      copyright: 'Copyright © AgentDeck',
    },
    docFooter: { prev: 'Previous', next: 'Next' },
    outline: { label: 'On this page', level: [2, 3] },
    lastUpdated: { text: 'Last updated' },
    darkModeSwitchLabel: 'Appearance',
    sidebarMenuLabel: 'Menu',
    returnToTopLabel: 'Return to top',
    langMenuLabel: 'Change language',
    notFound: {
      title: 'Page not found',
      quote: 'The link may have moved. Try the documentation home.',
      linkLabel: 'Home',
      linkText: 'Back to docs',
    },
  },
}

export default defineConfig({
  base: BASE,
  title: 'AgentDeck',
  description: zh.description,
  lang: 'zh-CN',
  titleTemplate: ':title · AgentDeck',
  cleanUrls: false,
  lastUpdated: true,
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: `${BASE}icons/logo.png` }],
    ['meta', { name: 'theme-color', content: '#14181f' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'AgentDeck' }],
    ['meta', { property: 'og:image', content: `https://shanelevs.github.io${BASE}icons/logo.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  themeConfig: {
    logo: '/icons/logo.png',
    socialLinks: [{ icon: 'github', link: REPO }],
    search: { provider: 'local' },
    editLink: {
      pattern: `${REPO}/edit/main/website/:path`,
      text: '在 GitHub 上编辑此页',
    },
    externalLinkIcon: true,
  },
  locales: {
    root: zh,
    en,
  },
  sitemap: { hostname: 'https://shanelevs.github.io/AgentDeck/' },
})
