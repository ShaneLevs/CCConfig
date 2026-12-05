// 从 models.dev 生成模型预设与品牌图标数据。
//
//   npm run models:update            # 联网拉取 catalog.json / labs 页 / 品牌 SVG 后重写两份 JSON
//   npm run models:update -- --offline   # 只用 .cache/models-dev 里的缓存（无网络时改生成逻辑）
//
// 产物：
//   src/data/modelPresets.json  模型预设（表单失焦自动填充的本地表）
//   src/data/modelBrands.json   lab / 供应商的品牌名与单色 SVG 图标
//
// models.dev 的结构：catalog.json = { providers, models }，models 是按 lab 归一的
// canonical 条目（不含价格与推理档位），providers.<id>.models 才是各家可调用的模型
// （含 cost / reasoning_options / canonical_model_id）。预设表因此以 canonical 为主键，
// 从 provider 条目汇总价格、推理档位与能力；OpenCode 这类「-free」渠道模型单独成条。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const CACHE_DIR = path.join(ROOT, '.cache/models-dev')
const PRESETS_PATH = path.join(ROOT, 'src/data/modelPresets.json')
const BRANDS_PATH = path.join(ROOT, 'src/data/modelBrands.json')

const CATALOG_URL = 'https://models.dev/catalog.json'
const LABS_URL = 'https://models.dev/labs'
const PROVIDER_LOGO_URL = (id) => `https://models.dev/logos/${id}.svg`
const LAB_LOGO_URL = (id) => `https://models.dev/logos/labs/${id}.svg`

const OFFLINE = process.argv.includes('--offline')
const REFRESH = process.argv.includes('--refresh')

// 出站协议映射：models.dev 的 npm 包 → 本应用通用库的 api 类型。
// 不认识的 npm 包（各家长 SDK）不进「添加供应商」候选，避免给出错误协议。
const NPM_API = {
  '@ai-sdk/openai': 'openai-completions',
  '@ai-sdk/openai-compatible': 'openai-completions',
  '@ai-sdk/openai-compatible-v5': 'openai-completions',
  '@ai-sdk/groq': 'openai-completions',
  '@ai-sdk/mistral': 'openai-completions',
  '@ai-sdk/xai': 'openai-completions',
  '@ai-sdk/cerebras': 'openai-completions',
  '@ai-sdk/deepinfra': 'openai-completions',
  '@ai-sdk/togetherai': 'openai-completions',
  '@ai-sdk/perplexity': 'openai-completions',
  '@openrouter/ai-sdk-provider': 'openai-completions',
  '@aihubmix/ai-sdk-provider': 'openai-completions',
  '@ai-sdk/azure': 'openai-completions',
  '@ai-sdk/anthropic': 'anthropic-messages',
  '@ai-sdk/google': 'google-generative-ai',
}

// 「添加供应商」候选：除了一方供应商，也保留这些常用的聚合 / 中转渠道。
const PROVIDER_PICKER_EXTRA = [
  'opencode', 'opencode-go', 'commandcode', 'openrouter', 'siliconflow', 'siliconflow-cn',
  'modelscope', 'aihubmix', 'volcengine', 'volcengine-coding-plan', 'tencent-tokenhub',
  'tencent-token-plan-intl', 'kimi-code-plan-global', 'kimi-code-plan-cn', 'xiaomi',
  'zhipuai-coding-plan', 'zai-coding-plan', 'minimax-coding-plan', 'alibaba-coding-plan',
  'alibaba-token-plan', 'longcat', 'agnes', 'qiniu-ai', 'scnet-token-plan', 'lmstudio',
  'ollama-cloud', 'huggingface', 'github-copilot', 'nvidia', 'groq', 'cerebras', 'deepinfra',
  'novita-ai', 'fireworks-ai', 'baseten', 'nebius', 'sambanova', 'vercel', 'requesty', 'kilo',
  'zenmux', 'poe', 'unorouter', 'tokenharbor', 'orcarouter', 'sarvam', 'baichuan', 'upstage',
  'stepfun', 'inclusionai', 'bytedance', 'chutes', 'modal', 'wandb', 'vultr', 'together',
]
// 供应商条目少于这个数量且不在白名单里时，图标不入包（目录仍保留，用于按名字识别品牌）。
const PROVIDER_LOGO_MIN_MODELS = 8

// 系列短名：用户常直接输入「glm」「qwen-flash」这类系列名，取该系列最新的稳定版本。
// 只列明确的系列名，避免把 gpt / claude 这类过宽的前缀固定到某一个模型。
const FAMILY_ALIASES = [
  'glm', 'glm-flash', 'qwen-flash', 'qwen-max', 'qwen-plus', 'deepseek-flash', 'deepseek-pro',
  'kimi', 'kimi-code', 'minimax-m', 'mimo-flash', 'gemini-flash', 'gemini-flash-lite',
  'gpt-codex', 'gpt-mini', 'gpt-nano', 'grok', 'grok-build', 'mistral-large', 'flint-free',
]

// 品牌名识别：models.dev 里没有的中文 / 口语叫法 → lab 或 provider 键。
const BRAND_ALIASES = {
  claude: 'lab:anthropic',
  gpt: 'lab:openai',
  chatgpt: 'lab:openai',
  gemini: 'lab:google',
  智谱: 'lab:zhipuai',
  zai: 'lab:zhipuai',
  通义: 'lab:alibaba',
  千问: 'lab:alibaba',
  qwen: 'lab:alibaba',
  月之暗面: 'lab:moonshotai',
  kimi: 'lab:moonshotai',
  moonshot: 'lab:moonshotai',
  硅基流动: 'provider:siliconflow',
  魔搭: 'provider:modelscope',
  火山: 'provider:volcengine',
  豆包: 'provider:volcengine',
  腾讯: 'provider:tencent-tokenhub',
  混元: 'provider:tencent-tokenhub',
  阿里: 'lab:alibaba',
  百度: 'lab:baidu',
  讯飞: 'lab:inclusionai',
  阶跃: 'lab:stepfun',
  小米: 'lab:xiaomi',
  mimo: 'lab:xiaomi',
  英伟达: 'lab:nvidia',
  微软: 'lab:microsoft',
  亚马逊: 'provider:amazon-bedrock',
  当前中转: null,
}

const log = (...args) => console.log('[models:update]', ...args)

// ==================== 抓取 ====================

const cachePath = (name) => path.join(CACHE_DIR, name)

const readCache = (file) => {
  try {
    return fs.readFileSync(cachePath(file), 'utf8')
  } catch (e) {
    return null
  }
}

const writeCache = (file, text) => {
  fs.mkdirSync(CACHE_DIR, { recursive: true })
  fs.writeFileSync(cachePath(file), text, 'utf8')
}

const request = async (url, timeoutMs = 120000) => {
  if (OFFLINE) throw new Error(`--offline 模式缺少缓存：${url}`)
  let lastError
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (e) {
      lastError = e
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1500))
    }
  }
  throw new Error(`抓取失败 ${url}: ${lastError && lastError.message}`)
}

const fetchText = async (url, cacheFile) => {
  const cached = !REFRESH && readCache(cacheFile)
  if (cached) return cached
  const text = await request(url)
  writeCache(cacheFile, text)
  return text
}

const mapLimit = async (items, limit, worker) => {
  const results = new Array(items.length)
  let cursor = 0
  const run = async () => {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return results
}

// ==================== 文本 / 图标处理 ====================

const LEVEL_ORDER = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

const shortId = (canonicalId) => String(canonicalId || '').split('/').pop()

const labOf = (canonicalId) => String(canonicalId || '').split('/')[0]

const prettify = (id) =>
  String(id || '')
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => (part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
    .join(' ')

const isChatModel = (model) => {
  const output = (model && model.modalities && model.modalities.output) || []
  const type = model && model.type
  return output.includes('text') && (type == null || type === 'chat')
}

const uniqueSorted = (values, order) => {
  const set = new Set(values)
  return order ? order.filter((v) => set.has(v)) : [...set]
}

// models.dev 对没有专属图标的 lab / 供应商返回同一个「通用方块」占位图。
// 渲染它只会让几十个品牌长得一模一样，当作没有图标处理（前端退回首字母方块）。
const PLACEHOLDER_LOGO = /d="M9\.8132 15\.9038L9 18\.75/

// 单色 SVG：models.dev 的图标统一用 currentColor，深色 / 浅色主题下都能跟随文字色。
// 含位图、脚本、外链或硬编码颜色的图标直接放弃（前端会退回首字母方块）。
const sanitizeSvg = (raw) => {
  let svg = String(raw || '')
  if (!svg.trim()) return null
  if (PLACEHOLDER_LOGO.test(svg)) return null
  svg = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/g, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
  if (/<script|<foreignObject|<image|<iframe|javascript:/i.test(svg)) return null
  if (/\son[a-z]+\s*=/i.test(svg)) return null
  if (/<style/i.test(svg)) return null

  const root = svg.match(/<svg\b([^>]*)>/i)
  if (!root) return null
  const attrs = root[1]
  const viewBox =
    (attrs.match(/viewBox\s*=\s*["']([^"']+)["']/i) || [])[1] ||
    (() => {
      const w = (attrs.match(/\swidth\s*=\s*["']([\d.]+)/i) || [])[1]
      const h = (attrs.match(/\sheight\s*=\s*["']([\d.]+)/i) || [])[1]
      return w && h ? `0 0 ${w} ${h}` : '0 0 24 24'
    })()

  const body = svg.slice(svg.indexOf('>', svg.indexOf(root[0])) + 1).replace(/<\/svg\s*>[\s\S]*$/i, '')
  if (!body.trim()) return null

  // 只接受单色图标：所有 fill / stroke 都必须是 currentColor、none 或本地引用。
  const paint = [...body.matchAll(/\s(?:fill|stroke|stop-color)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].trim())
  const paintOk = paint.every(
    (value) => /^currentColor$/i.test(value) || /^none$/i.test(value) || /^url\(#[\w.:-]+\)$/i.test(value),
  )
  if (!paintOk) return null

  // 尺寸 / class / style 只从 <svg> 标签上剔掉：body 里的 width / height 是几何数据
  // （logo-impossibl 的 <rect x="48" width="160" height="256"/>），洗掉就成了零面积。
  const stripRootNoise = (tag) => tag.replace(/\s(width|height|class|style|xml:space|enable-background)\s*=\s*["'][^"']*["']/gi, '')

  // 根节点的填色是上游唯一的默认值来源；它不属于 body，必须显式下沉到包裹组，
  // 否则 BrandMark 的 fill="none" 会被无自带 fill 的子路径继承，整块 0 墨迹。
  const rootFill = (attrs.match(/\bfill\s*=\s*["']([^"']*)["']/i) || [])[1]
  const rootStroke = (attrs.match(/\bstroke\s*=\s*["']([^"']*)["']/i) || [])[1]
  if (rootFill && !/^(currentColor|none)$/i.test(rootFill)) return null
  if (rootStroke && !/^(currentColor|none)$/i.test(rootStroke)) return null

  let clean = body
    .replace(/<svg\b[^>]*>/gi, stripRootNoise)
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .replace(/(\d+\.\d{3})\d+/g, '$1')
    .trim()

  // 根 fill="none" 只在真有描边时保留成组填色；没有描边的图标靠子元素自带 fill 上色，
  // 组上写 none 会让「将来漏了 fill 的子路径」静默消失。
  const hasStroke = rootStroke ? !/^none$/i.test(rootStroke) : /\sstroke\s*=\s*["'](?!none)/i.test(clean)
  const groupFill = /^none$/i.test(rootFill || '') && hasStroke ? 'none' : 'currentColor'
  const groupStroke = rootStroke && !/^none$/i.test(rootStroke) ? ' stroke="currentColor"' : ''
  const groupCaps = ['stroke-linecap', 'stroke-linejoin']
    .map((name) => {
      const value = (attrs.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i')) || [])[1]
      return value ? ` ${name}="${value}"` : ''
    })
    .join('')
  clean = `<g fill="${groupFill}"${groupStroke}${groupCaps}>${clean}</g>`
  // 个别供应商的图标是位图描摹，单条十几 KB；这类图标只在小尺寸出现，截断上限避免白占体积。
  if (clean.length > 8000) return null
  return { viewBox: viewBox.replace(/\s+/g, ' ').trim(), body: clean }
}

// 多个图标内联到同一页面时，<defs> 里的 id 会互相覆盖：按品牌键加前缀并同步 url(#…)。
const namespaceIds = (svg, key) => {
  const prefix = `b-${String(key).replace(/[^\w-]/g, '_')}-`
  if (!/\sid\s*=/.test(svg.body)) return svg
  const ids = [...svg.body.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)].map((m) => m[1])
  let body = svg.body
  for (const id of ids) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    body = body
      .replace(new RegExp(`id\\s*=\\s*["']${escaped}["']`, 'g'), `id="${prefix}${id}"`)
      .replace(new RegExp(`url\\(#${escaped}\\)`, 'g'), `url(#${prefix}${id})`)
      .replace(new RegExp(`href\\s*=\\s*["']#${escaped}["']`, 'g'), `href="#${prefix}${id}"`)
  }
  return { viewBox: svg.viewBox, body }
}

// ==================== 读取 labs 展示名 ====================

const parseLabNames = (html) => {
  const names = {}
  if (!html) return names
  for (const match of html.matchAll(/href="\/labs\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const id = match[1]
    const text = match[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim()
    if (id && text && !names[id]) names[id] = text
  }
  return names
}

// ==================== 预设构建 ====================

const buildPresets = ({ models, providers, labNames, catalogFetchedAt }) => {
  const canonicalIds = Object.keys(models)
  const chatCanonical = new Map()
  for (const id of canonicalIds) {
    if (isChatModel(models[id])) chatCanonical.set(id, models[id])
  }

  // 带 8 位日期的快照（claude-sonnet-4-5-20250929）不单独成条：无日期版本已覆盖。
  const datedDrops = new Map()
  for (const id of chatCanonical.keys()) {
    const match = shortId(id).match(/^(.*)-(\d{8})$/)
    if (!match) continue
    const base = `${labOf(id)}/${match[1]}`
    if (chatCanonical.has(base)) datedDrops.set(id, base)
  }

  // provider 条目按 canonical 聚合：价格、推理档位、结构化输出都以渠道数据为准。
  const refs = new Map()
  for (const provider of Object.values(providers)) {
    for (const entry of Object.values(provider.models || {})) {
      const canonical = entry.canonical_model_id
      if (!canonical || !chatCanonical.has(canonical)) continue
      if (!refs.has(canonical)) refs.set(canonical, [])
      refs.get(canonical).push({ providerId: provider.id, entry })
    }
  }

  const costSum = (cost) => {
    if (!cost) return Number.POSITIVE_INFINITY
    return (Number(cost.input) || 0) + (Number(cost.output) || 0)
  }

  // 参考渠道：先一方供应商（官网标价），再 OpenCode / CommandCode（本应用用户常用），最后取最低价。
  const pickRef = (canonicalId, list) => {
    if (!list || list.length === 0) return null
    const lab = labOf(canonicalId)
    const byId = (id) => list.find((item) => item.providerId === id)
    const preferred = byId(lab) || byId('opencode') || byId('commandcode')
    if (preferred) return preferred
    const withCost = list.filter((item) => item.entry.cost)
    if (withCost.length === 0) return list[0]
    return withCost.reduce((best, item) => (costSum(item.entry.cost) < costSum(best.entry.cost) ? item : best))
  }

  const freeFamilies = new Map()
  for (const providerId of ['opencode', 'opencode-go']) {
    const provider = providers[providerId]
    if (!provider) continue
    for (const [modelId, entry] of Object.entries(provider.models || {})) {
      if (!/-free$/.test(modelId)) continue
      const canonical = entry.canonical_model_id
      if (!canonical) continue
      if (!freeFamilies.has(canonical)) freeFamilies.set(canonical, [])
      freeFamilies.get(canonical).push({ providerId, modelId, entry })
    }
  }

  const buildEntry = (canonicalId, model) => {
    const list = refs.get(canonicalId) || []
    const ref = pickRef(canonicalId, list)
    const cost = ref && ref.entry.cost ? ref.entry.cost : null
    const efforts = []
    let toggle = false
    let budget = null
    let structured = false
    for (const item of list) {
      for (const option of item.entry.reasoning_options || []) {
        if (option.type === 'effort') efforts.push(...(option.values || []))
        else if (option.type === 'toggle') toggle = true
        else if (option.type === 'budget_tokens') {
          const min = Number(option.min)
          const max = Number(option.max)
          if (Number.isFinite(min) && min > 0) budget = { ...(budget || {}), min }
          if (Number.isFinite(max) && max > 0) budget = { ...(budget || {}), max }
        }
      }
      if (item.entry.structured_output) structured = true
    }
    const reasoning = !!model.reasoning
    const entry = {
      id: shortId(canonicalId),
      name: model.name || shortId(canonicalId),
      family: model.family || shortId(canonicalId),
      lab: labOf(canonicalId),
      aliases: [],
      contextWindow: Number((model.limit || {}).context) || 0,
      maxInputTokens: Number((model.limit || {}).input) || null,
      maxTokens: Number((model.limit || {}).output) || 0,
      input: (model.modalities && model.modalities.input) || ['text'],
      output: (model.modalities && model.modalities.output) || ['text'],
      reasoning,
      reasoningEfforts: reasoning ? uniqueSorted(efforts, LEVEL_ORDER) : [],
      capabilities: ['streaming', ...(model.tool_call ? ['tools'] : []), ...(structured ? ['json_schema'] : [])],
      // 渠道没给价格时不写 cost：写全 0 会被当成免费模型，与 free 语义冲突。
      free: !!cost && !cost.input && !cost.output && !cost.cache_read && !cost.cache_write,
      releaseDate: model.release_date || null,
      description: model.description || '',
    }
    if (cost) {
      entry.cost = {
        input: Number(cost.input) || 0,
        output: Number(cost.output) || 0,
        cacheRead: cost.cache_read != null ? Number(cost.cache_read) : null,
        cacheWrite: cost.cache_write != null ? Number(cost.cache_write) : null,
      }
    }
    if (reasoning && toggle) entry.reasoningToggle = true
    if (reasoning && budget) entry.reasoningBudget = budget
    // 长上下文阶梯价：只保留按上下文长度分档的条目（models.dev 目前只有这一种）。
    const tiers = []
    for (const tier of (cost && cost.tiers) || []) {
      const kind = tier.tier && tier.tier.type
      const size = Number(tier.tier && tier.tier.size)
      if (kind !== 'context' || !size) continue
      tiers.push({
        contextAbove: size,
        input: Number(tier.input) || 0,
        output: Number(tier.output) || 0,
        cacheRead: tier.cache_read != null ? Number(tier.cache_read) : null,
        cacheWrite: tier.cache_write != null ? Number(tier.cache_write) : null,
      })
    }
    if (tiers.length) entry.costTiers = tiers.sort((a, b) => a.contextAbove - b.contextAbove)
    const deprecated = list.length > 0 && list.every((item) => item.entry.status === 'deprecated')
    if (deprecated) entry.deprecated = true
    return entry
  }

  const entries = []
  const byId = new Map()
  const upsert = (entry) => {
    if (!entry || !entry.id) return
    if (byId.has(entry.id)) return
    byId.set(entry.id, entry)
    entries.push(entry)
  }

  for (const [canonicalId, model] of chatCanonical) {
    if (datedDrops.has(canonicalId)) continue
    const entry = buildEntry(canonicalId, model)
    upsert(entry)
  }

  // OpenCode 上的 -free 渠道模型是用户实际会输入的独立 ID，单独成条并标成免费。
  for (const [canonicalId, variants] of freeFamilies) {
    if (datedDrops.get(canonicalId)) continue
    const base = byId.get(shortId(canonicalId))
    if (!base) continue
    for (const variant of variants) {
      const item = variant.entry
      const limit = item.limit || {}
      const cost = item.cost || {}
      upsert({
        ...base,
        id: variant.modelId,
        name: item.name || variant.modelId,
        aliases: [],
        contextWindow: Number(limit.context) || base.contextWindow,
        maxInputTokens: Number(limit.input) || null,
        maxTokens: Number(limit.output) || base.maxTokens,
        free: true,
        cost: {
          input: Number(cost.input) || 0,
          output: Number(cost.output) || 0,
          cacheRead: cost.cache_read != null ? Number(cost.cache_read) : 0,
          cacheWrite: cost.cache_write != null ? Number(cost.cache_write) : null,
        },
      })
    }
  }

  // 没有 canonical 归一的渠道模型（big-pickle、iceman-free 这类 OpenCode 专有 ID）也要能匹配。
  for (const providerId of ['opencode', 'opencode-go']) {
    const provider = providers[providerId]
    if (!provider) continue
    for (const [modelId, item] of Object.entries(provider.models || {})) {
      if (item.canonical_model_id || !isChatModel(item)) continue
      const limit = item.limit || {}
      const cost = item.cost || {}
      const efforts = []
      let toggle = false
      for (const option of item.reasoning_options || []) {
        if (option.type === 'effort') efforts.push(...(option.values || []))
        else if (option.type === 'toggle') toggle = true
      }
      const entry = {
        id: modelId,
        name: item.name || modelId,
        family: item.family || modelId,
        lab: providerId,
        aliases: [],
        contextWindow: Number(limit.context) || 0,
        maxInputTokens: Number(limit.input) || null,
        maxTokens: Number(limit.output) || 0,
        input: (item.modalities && item.modalities.input) || ['text'],
        output: (item.modalities && item.modalities.output) || ['text'],
        reasoning: !!item.reasoning,
        reasoningEfforts: item.reasoning ? uniqueSorted(efforts, LEVEL_ORDER) : [],
        capabilities: ['streaming', ...(item.tool_call ? ['tools'] : [])],
        free: !cost.input && !cost.output,
        cost: {
          input: Number(cost.input) || 0,
          output: Number(cost.output) || 0,
          cacheRead: cost.cache_read != null ? Number(cost.cache_read) : null,
          cacheWrite: cost.cache_write != null ? Number(cost.cache_write) : null,
        },
        releaseDate: item.release_date || null,
        description: item.description || '',
      }
      if (item.reasoning && toggle) entry.reasoningToggle = true
      if (item.status === 'deprecated') entry.deprecated = true
      upsert(entry)
    }
  }

  // 别名：渠道模型 ID（opencode / commandcode）指回同一个 canonical 时，作为输入提示。
  const primaryIds = new Set(entries.map((entry) => entry.id))
  const tokenKey = (value) => String(value || '').toLowerCase().match(/[a-z]+|\d+/g)?.join('-') || ''
  const claimed = new Map()
  for (const entry of entries) claimed.set(entry.id, entry)
  for (const providerId of ['opencode', 'commandcode', 'openrouter']) {
    const provider = providers[providerId]
    if (!provider) continue
    for (const [modelId, item] of Object.entries(provider.models || {})) {
      const canonical = item.canonical_model_id
      if (!canonical || datedDrops.has(canonical)) continue
      const target = claimed.get(shortId(canonical))
      if (!target || target.id === modelId) continue
      if (primaryIds.has(modelId)) continue
      if (target.aliases.includes(modelId)) continue
      if (tokenKey(modelId) === tokenKey(target.id)) continue
      const owner = [...claimed.values()].find((entry) => entry.aliases.includes(modelId))
      if (owner && owner !== target) continue
      target.aliases.push(modelId)
    }
  }

  // 系列短名 → 该系列最新稳定版（排除 preview / next / exp / thinking 之类的变体）。
  const newestInFamily = (family) => {
    const candidates = entries.filter(
      (entry) =>
        entry.family === family &&
        !/-preview|-next|-exp\b|-thinking|-highspeed/.test(entry.id) &&
        !/-\d{4}$/.test(entry.id) &&
        !entry.id.endsWith('-free'),
    )
    if (candidates.length === 0) return null
    candidates.sort((a, b) => String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')))
    return candidates[0]
  }
  for (const family of FAMILY_ALIASES) {
    const target = newestInFamily(family)
    if (!target) continue
    const alias = family === 'flint-free' ? 'flint-free' : family
    if (primaryIds.has(alias)) continue
    if (!target.aliases.includes(alias)) target.aliases.push(alias)
  }

  // 别名必须唯一：同一渠道 ID 只归属第一个声明它的模型（canonical 版本），
  // 否则精确匹配会随条目顺序落到免费变体或日期快照上。
  const aliasOwner = new Map()
  for (const entry of entries) {
    const own = new Set()
    entry.aliases = entry.aliases.filter((alias) => {
      const lower = String(alias).toLowerCase()
      if (own.has(lower)) return false
      own.add(lower)
      if (aliasOwner.has(lower)) return false
      aliasOwner.set(lower, entry.id)
      return true
    })
    entry.aliases.sort()
  }

  // 空值不落库：生成的表很大，null / 空数组占掉的体积比信息还多。
  const compact = (value) => {
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (item == null) continue
      if (Array.isArray(item) && item.length === 0) continue
      if (typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length === 0) continue
      out[key] = item
    }
    return out
  }

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]
    if (entry.description && entry.description.length > 160) {
      entry.description = `${entry.description.slice(0, 157)}…`
    }
    delete entry.type
    if (entry.aliases && entry.aliases.length === 0) delete entry.aliases
    if (entry.cost) entry.cost = compact(entry.cost)
    // 渠道没给价格时没有 cost，比写 0 更准确（0 会被当成免费模型）。
    entries[i] = compact(entry)
  }

  // 排序：lab → 发布时间倒序 → id，保证生成结果稳定、diff 可读。
  entries.sort(
    (a, b) =>
      String(a.lab).localeCompare(String(b.lab)) ||
      String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')) ||
      a.id.localeCompare(b.id),
  )

  const labList = [...new Set(entries.map((entry) => entry.lab))].sort()
  const labs = {}
  for (const lab of labList) labs[lab] = labNames[lab] || prettify(lab)

  return {
    data: {
      schemaVersion: 2,
      source: {
        name: 'models.dev',
        url: 'https://models.dev',
        catalogFetchedAt,
      },
      currency: 'USD',
      priceUnit: 'per 1M tokens',
      scope: {
        types: ['chat'],
        totalModels: chatCanonical.size,
        presetModels: entries.length,
      },
      labs,
      models: entries,
    },
    labList,
  }
}

// ==================== 品牌 / 图标构建 ====================

const buildBrands = async ({ providers, labList, labNames, catalogFetchedAt }) => {
  const logos = {}
  const logoByHash = new Map()

  const putLogo = async (key, url) => {
    let raw
    try {
      raw = await fetchText(url, `logo-${key.replace(/[^\w.-]/g, '_')}.svg`)
    } catch (e) {
      return null
    }
    // 上游偶尔返回半截文件（缓存里也会留下截断副本）：这种 SVG 在浏览器里整块解析失败，
    // 渲染不出任何像素。宁可没有图标，也不要一个语法就错的图标。
    if (!/<\/svg\s*>\s*$/i.test(String(raw).trim())) {
      log(`跳过截断的图标：${key}`)
      return null
    }
    const clean = sanitizeSvg(raw)
    if (!clean) return null
    const namespaced = namespaceIds(clean, key)
    const hash = crypto.createHash('sha1').update(namespaced.body).digest('hex')
    if (logoByHash.has(hash)) return logoByHash.get(hash)
    logos[key] = namespaced
    logoByHash.set(hash, key)
    return key
  }

  const providerEntries = []
  for (const provider of Object.values(providers)) {
    const apiType = NPM_API[provider.npm] || null
    const baseUrl = provider.api || null
    const modelCount = Object.keys(provider.models || {}).length
    providerEntries.push({
      id: provider.id,
      name: provider.name || provider.id,
      baseUrl,
      apiType,
      doc: provider.doc || null,
      modelCount,
      // 「添加供应商」只列能直接填出 Base URL 的条目
      pickable: !!baseUrl && !!apiType,
    })
  }
  providerEntries.sort((a, b) => b.modelCount - a.modelCount || a.id.localeCompare(b.id))

  const curated = new Set(PROVIDER_PICKER_EXTRA)
  const providerBrands = {}
  for (const provider of providerEntries) {
    const wantsLogo =
      curated.has(provider.id) ||
      (provider.modelCount >= PROVIDER_LOGO_MIN_MODELS && provider.pickable) ||
      labList.includes(provider.id)
    providerBrands[provider.id] = {
      name: provider.name,
      logo: wantsLogo ? await putLogo(provider.id, PROVIDER_LOGO_URL(provider.id)) : null,
      baseUrl: provider.baseUrl,
      apiType: provider.apiType,
      doc: provider.doc,
      modelCount: provider.modelCount,
      pickable: provider.pickable,
    }
  }

  // lab 没有官方图标时退到同名 / 同名公司的供应商图标（如 bytedance-seed → ByteDance 渠道）。
  const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const providerLogoByKey = new Map()
  const providerLogoCandidates = []
  for (const provider of Object.values(providerBrands)) {
    if (!provider.logo) continue
    for (const key of [normalize(provider.name), normalize(provider.id)]) {
      if (key && !providerLogoByKey.has(key)) providerLogoByKey.set(key, provider.logo)
    }
    providerLogoCandidates.push({ key: normalize(provider.name), logo: provider.logo })
  }
  // 名称互为前缀也算同一家：ByteDance Seed ↔ ByteDance、StepFun ↔ StepFun (China)、
  // Amazon ↔ Amazon Bedrock。长度不足 4 的不参与，避免 "ai" 这类短名误配。
  const logoForLab = (name, lab) => {
    const exact = providerLogoByKey.get(normalize(name)) || providerLogoByKey.get(normalize(lab))
    if (exact) return exact
    const target = normalize(name)
    if (target.length < 4) return null
    const hit = providerLogoCandidates.find(
      (item) =>
        item.key.length >= 4 &&
        (item.key.startsWith(target) || target.startsWith(item.key)),
    )
    return hit ? hit.logo : null
  }

  const labs = {}
  for (const lab of labList) {
    const name = labNames[lab] || prettify(lab)
    let logo = await putLogo(`lab-${lab}`, LAB_LOGO_URL(lab))
    if (!logo) logo = logoForLab(name, lab)
    labs[lab] = { name, logo }
  }

  return {
    schemaVersion: 1,
    source: { name: 'models.dev', url: 'https://models.dev', catalogFetchedAt },
    logos,
    labs,
    providers: providerBrands,
    aliases: Object.fromEntries(Object.entries(BRAND_ALIASES).filter(([, value]) => value)),
  }
}

// ==================== 主流程 ====================

const main = async () => {
  log(OFFLINE ? '离线模式：使用 .cache/models-dev 缓存' : '拉取 models.dev catalog…')
  const catalogText = await fetchText(CATALOG_URL, 'catalog.json')
  const catalog = JSON.parse(catalogText)
  if (!catalog || !catalog.models || !catalog.providers) throw new Error('catalog.json 结构不符合预期')
  const catalogFetchedAt = new Date().toISOString()
  log(`catalog：${Object.keys(catalog.providers).length} 个供应商、${Object.keys(catalog.models).length} 个 canonical 模型`)

  let labNames = {}
  try {
    labNames = parseLabNames(await fetchText(LABS_URL, 'labs.html'))
  } catch (e) {
    log(`labs 展示名抓取失败，回退 id 推断：${e.message}`)
  }

  const { data, labList } = buildPresets({
    models: catalog.models,
    providers: catalog.providers,
    labNames,
    catalogFetchedAt,
  })

  log('拉取品牌 SVG…')
  const brands = await buildBrands({
    providers: catalog.providers,
    labList,
    labNames,
    catalogFetchedAt,
  })

  // 预设表逐条一行：几百条记录按两空格缩进会多占约 150 KB，逐条一行也让 diff 只落在改动的模型上。
  const modelsJson = data.models.map((model) => JSON.stringify(model)).join(',\n')
  const presetsText = `{\n${Object.entries(data)
    .filter(([key]) => key !== 'models')
    .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
    .join('\n')}\n  "models": [\n${modelsJson}\n  ]\n}\n`
  fs.writeFileSync(PRESETS_PATH, presetsText, 'utf8')
  // 图标同样是逐条一行：单条 body 很长，缩进对可读性没有帮助。
  const brandsJson = Object.entries(brands)
    .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
    .join(',\n')
  fs.writeFileSync(BRANDS_PATH, `{\n${brandsJson}\n}\n`, 'utf8')

  const kb = (value) => `${(Buffer.byteLength(value) / 1024).toFixed(0)} KB`
  log(`写入 src/data/modelPresets.json：${data.models.length} 条（${kb(fs.readFileSync(PRESETS_PATH, 'utf8'))}）`)
  log(
    `写入 src/data/modelBrands.json：${Object.keys(brands.logos).length} 个图标、` +
      `${Object.keys(brands.labs).length} 个 lab、${Object.keys(brands.providers).length} 个供应商（${kb(fs.readFileSync(BRANDS_PATH, 'utf8'))}）`,
  )
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error)
  process.exit(1)
})
