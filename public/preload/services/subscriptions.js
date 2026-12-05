// 「订阅」用量：用户手动添加已订阅的服务，插件代他查用量，
// 结果同时显示在订阅页和桌面版菜单栏（托盘）里。
//
// 两种凭证：
//   Cookie   —— open-design 这类站点只给浏览器登录态（better-auth 的 HttpOnly 会话 Cookie），
//               没有公开的用量接口和 token 分发；用户在浏览器里已经登录了，就直接读那份 Cookie
//               去请求它自己前端调用的接口，不额外要一次登录。
//   API Key  —— OpenCode Go / Command Code 的用量接口只认 Bearer Key，没有可复用的浏览器会话；
//               用户粘贴一次，加密存本机，刷新时直接请求官方接口。
//
// 结构：
//   ADAPTERS  每个站点一个适配器（凭证类型、接口路径、返回结构解析都不同）
//   storage   DB 文档 ccconfig_subscriptions_<nativeId>；Cookie / API Key 经 crypto.encrypt 落盘（AES-256-CBC）
//   fetch     node:https 直连；返回值必须是纯 JSON 可往返结构（桌面版走 HTTP JSON）
//
// 密钥只在 sidecar/preload 里解密，getSubscriptions() 返回给渲染层的数据不含 Cookie / Key 原文。
//
// 通用配置里的供应商如果指向 Command Code / OpenCode Go 的接口（baseUrl 命中对应域名），
// 刷新用量时会自动关联成一条订阅（credentialSource='common'），Key 直接取自通用供应商主数据；
// 用户在订阅页手动换了 Key 之后那条记录就归用户管，不再跟随通用配置。
const db = require('./db')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const https = require('node:https')
const crypto = require('./crypto')
const { inspectDir } = require('./browser-cookies')
const { createWorkerRunner, resolveWorkerPath } = require('./worker-runner')
const { t } = require('./i18n')
const { assertSafeUrl, safeLookup } = require('./net-guard')
const { readCommonProviders } = require('./common')
const deepseekSchedule = require('./deepseek-schedule')

const DOC_PREFIX = 'ccconfig_subscriptions_'

// 每 5 分钟最多自动查一次（用户手动刷新不受限）：接口没有 ratelimit 头，但也没必要一直打
const AUTO_REFRESH_MS = 5 * 60 * 1000
// 单次请求超时：open-design 实测约 800ms，给足余量但仍要能失败（托盘/UI 会等）
const REQUEST_TIMEOUT_MS = 15 * 1000

// 错误码 → 渲染层按 code 决定是「去登录」还是「稍后重试」，不靠 message 字符串匹配
const ERR_UNAUTHORIZED = 'unauthorized'
// 用户手抄 Cookie 时记的来源标签（品牌名不翻译；UI 用 i18n 文案显示，不直接展示这个值）
const SOURCE_MANUAL = 'manual'
const ERR_NETWORK = 'network'
const ERR_HTTP = 'http'
const ERR_EMPTY = 'empty'
const ERR_DISABLED = 'disabled'
// 手抄 Cookie 常见的格式错误（只粘了值、没带「名称=」），单独一个码以免提示成「接口没返回数据」
const ERR_INVALID_COOKIE = 'invalid_cookie'
const CONSENT_PREFIX = 'ccconfig_subscription_consent_'

// 适配器凭证类型：cookie 走浏览器登录态，apiKey 由用户手填并加密保存在本机
const AUTH_COOKIE = 'cookie'
const AUTH_API_KEY = 'apiKey'
// 凭证来源：用户手填 / 自动关联通用配置里的同名供应商
const SOURCE_COMMON = 'common'
// 还没填 API Key（或编辑时被清空）
const ERR_NO_KEY = 'no_key'
// Key 有效但没有对应套餐（OpenCode Go 对无订阅账号返回 403）
const ERR_NO_PLAN = 'no_plan'
// API Key 型订阅只能由用户重新粘贴，不能像 Cookie 那样回浏览器读取
const ERR_MANUAL_ONLY = 'manual_only'
// DeepSeek 平台私有接口（platform.deepseek.com）的三种情况，必须分开处理：
//   429 + HTML「Request Blocked」—— 不带浏览器 UA 被边缘拦截，跟凭证、网络都无关
//   40002 Missing Token         —— 没有平台登录态，引导用户去粘贴
//   40003 Authorization Failed  —— 登录态过期，引导用户重新粘贴
const ERR_PLATFORM_BLOCKED = 'platform_blocked'
const ERR_PLATFORM_TOKEN_MISSING = 'platform_token_missing'
const ERR_PLATFORM_TOKEN_EXPIRED = 'platform_token_expired'
// 用户粘贴的平台登录态认不出（空串 / 截断 JSON / value 不是字符串）
const ERR_INVALID_PLATFORM_TOKEN = 'invalid_platform_token'
// Cookie 扫描超过上限（钥匙串授权框没人点等），UI 给「稍后重试」，不当成没登录
const ERR_TIMEOUT = 'timeout'

const makeError = (code, message, extra) => Object.assign(new Error(message), { code, ...extra })

const consentDocId = () => `${CONSENT_PREFIX}${db.getNativeId() || ''}`

const getSubscriptionConsent = () => {
  try {
    const doc = db.get(consentDocId())
    return {
      enabled: !!(doc && doc.data && doc.data.enabled === true),
      answered: !!(doc && doc.data && doc.data.answered === true),
    }
  } catch (e) {
    return { enabled: false, answered: false }
  }
}

const setSubscriptionConsent = (enabled) => {
  const docId = consentDocId()
  const existing = db.get(docId)
  const doc = { _id: docId, data: { enabled: !!enabled, answered: true }, updatedAt: Date.now() }
  if (existing && existing._rev) doc._rev = existing._rev
  db.put(doc)
  return getSubscriptionConsent()
}

const requireSubscriptionConsent = () => {
  if (!getSubscriptionConsent().enabled) {
    throw makeError(ERR_DISABLED, 'subscription usage disabled')
  }
}

// ==================== HTTP ====================

/**
 * GET 一个 JSON，headers 由适配器决定（Cookie 或 Authorization）。
 * 404/500 等非 2xx 抛 ERR_HTTP；401 抛 ERR_UNAUTHORIZED，403 单独标记，
 * 让上层区分「登录态失效」和「Key 没有套餐权限」。
 */
const requestJson = (url, headers) =>
  new Promise((resolve, reject) => {
    let target
    try {
      target = assertSafeUrl(url)
      if (target.protocol !== 'https:') throw new Error(t('service.common.invalidUrl'))
    } catch (e) {
      return reject(makeError(ERR_HTTP, e.message || `bad url: ${url}`))
    }
    const req = https.get(
      target,
      {
        headers: {
          Accept: 'application/json',
          ...headers,
        },
        lookup: safeLookup,
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        let raw = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => (raw += chunk))
        res.on('end', () => {
          if (res.statusCode === 401 || res.statusCode === 403) {
            return reject(
              makeError(ERR_UNAUTHORIZED, 'unauthorized', {
                status: res.statusCode,
                forbidden: res.statusCode === 403,
              }),
            )
          }
          // 429 常常不是 JSON（平台边缘会直接回 HTML「Request Blocked」），
          // 单独标出来，别让上层把它当成凭证失效或普通 HTTP 错误
          if (res.statusCode === 429) {
            return reject(
              makeError(ERR_HTTP, 'HTTP 429', { status: 429, blocked: true, body: raw.slice(0, 2000) }),
            )
          }
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return reject(makeError(ERR_HTTP, `HTTP ${res.statusCode}`, { status: res.statusCode }))
          }
          if (!raw) return resolve(null)
          try {
            resolve(JSON.parse(raw))
          } catch {
            reject(makeError(ERR_HTTP, 'invalid json'))
          }
        })
      },
    )
    req.on('timeout', () => req.destroy(makeError(ERR_NETWORK, 'timeout')))
    req.on('error', (e) => reject(e.code === ERR_UNAUTHORIZED ? e : makeError(ERR_NETWORK, e.message)))
  })

const getJson = (url, cookie) => requestJson(url, { Cookie: cookie })

const localTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

// 接口把 credits / 金额都当**字符串**返回（"2265"、"1.0000"），直接判 typeof number 会全变 null
const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

// API Key 型订阅与手填 Cookie 同一套：用户粘贴一次，加密存本机，刷新时复用
const isNonEmptyString = (v) => typeof v === 'string' && v.trim() !== ''

// ==================== DeepSeek：余额 + 平台用量 ====================
// 余额走公开接口（只认 API Key）；今日 / 月度消耗走 platform.deepseek.com 的私有接口，
// 用的是网页登录态里的 userToken（与 API Key 是两套凭证，所以每行订阅可以各存一份）。
const DEEPSEEK_BALANCE_URL = 'https://api.deepseek.com/user/balance'
const DEEPSEEK_PLATFORM_ORIGIN = 'https://platform.deepseek.com'
const DEEPSEEK_COST_PATH = '/api/v0/usage/by_api_key/cost'
const DEEPSEEK_AMOUNT_PATH = '/api/v0/usage/by_api_key/amount'
// 平台边缘会拦掉非浏览器 UA（直接回 429 HTML）：这是请求被拦截，不是凭证问题
const DEEPSEEK_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const DEEPSEEK_TZ_SECONDS = 8 * 3600
const TOKEN_USAGE_KEYS = ['PROMPT_CACHE_HIT_TOKEN', 'PROMPT_CACHE_MISS_TOKEN', 'RESPONSE_TOKEN']

// 余额接口的金额是字符串，余额可能是负数（欠费），is_available 可能为 false
const parseDeepseekBalance = (body) => {
  const infos = body && body.balance_infos
  if (!Array.isArray(infos) || !infos.length) {
    throw makeError(ERR_EMPTY, 'unexpected balance response', {
      detail: JSON.stringify(body || null).slice(0, 4000),
    })
  }
  const info = infos.find((i) => i && i.currency === 'CNY') || infos[0]
  const total = num(info.total_balance)
  if (total === null) {
    throw makeError(ERR_EMPTY, 'balance missing total_balance', {
      detail: JSON.stringify(body || null).slice(0, 4000),
    })
  }
  return {
    currency: isNonEmptyString(info.currency) ? info.currency : 'CNY',
    total,
    granted: num(info.granted_balance),
    toppedUp: num(info.topped_up_balance),
    available: body.is_available === true,
  }
}

// 平台返回的 time 可能是日期字符串、ISO 时间或 Unix 秒/毫秒；认不出时返回 null
const deepseekDayKeyOfTime = (value) => {
  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
    if (match) return `${match[1]}-${match[2]}-${match[3]}`
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return deepseekSchedule.dayKeyAt(parsed)
  }
  const n = num(value)
  // 小于 1e9 基本是「当天第几小时」这类相对值，无法还原日期
  if (n === null || n < 1e9) return null
  return deepseekSchedule.dayKeyAt(n > 1e12 ? n : n * 1000)
}

const walkJson = (node, visit) => {
  if (Array.isArray(node)) {
    for (const entry of node) walkJson(entry, visit)
    return
  }
  if (node && typeof node === 'object') {
    visit(node)
    for (const value of Object.values(node)) walkJson(value, visit)
  }
}

// cost 响应有两种族：
//   新族（start/end）：biz_data.data[] 按币种分组 → series[].buckets[].cost
//                     也有 biz_data.series[] 直接挂在 biz_data 下的变体
//   旧族（month/year）：biz_data.days[].data[].usage[]，金额一般是字符串
// 统一收成「某天花了多少」；某天没有日期字段时落到 fallbackDay。
// 信封认得但没有金额（当天没花钱）返回 0；形状完全不认识才抛 empty，并带原始 JSON 供排查。
const collectCosts = (node, dayKey, add, inUsage) => {
  if (Array.isArray(node)) {
    for (const entry of node) collectCosts(entry, dayKey, add, inUsage)
    return
  }
  if (!node || typeof node !== 'object') return
  const ownDay = deepseekDayKeyOfTime(node.time ?? node.date ?? node.day ?? node.timestamp) || dayKey
  // 新族是 { time, cost }；旧族的 usage[] 条目金额字段叫 amount，都用字符串返回
  const amount = Object.prototype.hasOwnProperty.call(node, 'cost')
    ? num(node.cost)
    : inUsage && Object.prototype.hasOwnProperty.call(node, 'amount')
      ? num(node.amount)
      : null
  if (amount !== null) add(amount, ownDay)
  for (const [key, value] of Object.entries(node)) {
    if (value && typeof value === 'object') collectCosts(value, ownDay, add, key === 'usage')
  }
}

const parseDeepseekCost = (bizData, fallbackDay) => {
  const known =
    bizData &&
    typeof bizData === 'object' &&
    (Array.isArray(bizData.series) || Array.isArray(bizData.days) || Array.isArray(bizData.data))
  if (!known) {
    throw makeError(ERR_EMPTY, 'unexpected cost response', {
      detail: JSON.stringify(bizData || null).slice(0, 4000),
    })
  }
  const days = new Map()
  let total = 0
  const add = (value, dayKey) => {
    total += value
    const key = dayKey || fallbackDay || null
    if (key) days.set(key, (days.get(key) || 0) + value)
  }
  collectCosts(bizData, null, add)
  return {
    total: Number(total.toFixed(6)),
    days: Array.from(days.entries())
      .map(([date, cost]) => ({ date, cost: Number(cost.toFixed(6)) }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  }
}

// amount 响应：buckets[].usage 里有四个计数字段；只累加 token，REQUEST 是请求次数
const parseDeepseekTokens = (bizData) => {
  let tokens = 0
  let sawUsage = false
  walkJson(bizData, (node) => {
    for (const key of TOKEN_USAGE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(node, key)) continue
      const value = num(node[key])
      if (value === null) continue
      tokens += value
      sawUsage = true
    }
  })
  return sawUsage ? tokens : null
}

// 北京时间某天的起止（毫秒）：平台接口的 start/end 是「北京时间当日零点」的 Unix 秒
const beijingDayRange = (ms) => {
  const start = deepseekSchedule.startOfBeijingDay(ms)
  return { start, end: start + 24 * 3600 * 1000 - 1000 }
}

const beijingMonthRange = (year, month, now) => {
  const start = Date.UTC(year, month - 1, 1) - DEEPSEEK_TZ_SECONDS * 1000
  const nextMonth = month === 12 ? Date.UTC(year + 1, 0, 1) : Date.UTC(year, month, 1)
  const end = nextMonth - DEEPSEEK_TZ_SECONDS * 1000 - 1000
  return { start, end: Math.min(end, now) }
}

const platformGet = async (pathname, token, range) => {
  const url = new URL(pathname, DEEPSEEK_PLATFORM_ORIGIN)
  url.searchParams.set('start', String(Math.floor(range.start / 1000)))
  url.searchParams.set('end', String(Math.floor(range.end / 1000)))
  url.searchParams.set('tz', String(DEEPSEEK_TZ_SECONDS))
  let body
  try {
    body = await requestJson(url.toString(), {
      'user-agent': DEEPSEEK_UA,
      authorization: `Bearer ${token}`,
      'x-app-version': '1.0.0',
      origin: DEEPSEEK_PLATFORM_ORIGIN,
      referer: `${DEEPSEEK_PLATFORM_ORIGIN}/usage`,
    })
  } catch (e) {
    // 429 + HTML「Request Blocked」：平台边缘拦截，不能报成凭证失效
    if (e.code === ERR_HTTP && e.blocked) {
      throw makeError(ERR_PLATFORM_BLOCKED, 'platform request blocked', { status: 429, detail: e.body })
    }
    throw e
  }
  const code = num(body && body.code)
  if (code === 40002) throw makeError(ERR_PLATFORM_TOKEN_MISSING, 'missing platform token')
  if (code === 40003) throw makeError(ERR_PLATFORM_TOKEN_EXPIRED, 'platform token expired')
  if (code !== 0) {
    throw makeError(ERR_EMPTY, `platform code ${code}`, {
      detail: JSON.stringify(body || null).slice(0, 4000),
    })
  }
  const data = (body && body.data) || {}
  const bizCode = num(data.biz_code)
  if (bizCode !== null && bizCode !== 0) {
    throw makeError(ERR_EMPTY, `platform biz_code ${bizCode}`, {
      detail: JSON.stringify(body || null).slice(0, 4000),
    })
  }
  return data.biz_data || {}
}

const deepseekFetchMonth = async (platformToken, year, month, now = Date.now()) => {
  const range = beijingMonthRange(year, month, now)
  if (range.end <= range.start) {
    return { year, month, cost: 0, days: [] }
  }
  const bizData = await platformGet(DEEPSEEK_COST_PATH, platformToken, range)
  // 响应里没有日期时无法按天归档，只保留合计（旧族形状）
  const parsed = parseDeepseekCost(bizData, null)
  return { year, month, cost: parsed.total, days: parsed.days }
}

const deepseekFetchToday = async (platformToken, now = Date.now()) => {
  const dayKey = deepseekSchedule.dayKeyAt(now)
  const range = beijingDayRange(now)
  const [costBody, amountBody] = await Promise.all([
    platformGet(DEEPSEEK_COST_PATH, platformToken, range),
    platformGet(DEEPSEEK_AMOUNT_PATH, platformToken, range),
  ])
  const cost = parseDeepseekCost(costBody, dayKey)
  return { date: dayKey, cost: cost.total, tokens: parseDeepseekTokens(amountBody) }
}

const deepseek = {
  id: 'deepseek',
  label: 'DeepSeek',
  authKind: AUTH_API_KEY,
  loginUrl: 'https://platform.deepseek.com/usage',
  // 通用配置里把 DeepSeek 当供应商时填的是 api.deepseek.com（含 /anthropic 变体）
  matchesBaseUrl: (baseUrl) => {
    const url = parseUrl(baseUrl)
    return !!url && url.hostname === 'api.deepseek.com'
  },
  // 平台登录态可选：没有它只显示余额与峰谷，不报错
  platformToken: true,

  async fetchUsage(credential) {
    const key = typeof credential === 'string' ? credential : credential && credential.key
    const platformToken = credential && typeof credential === 'object' ? credential.platformToken : ''
    if (!isNonEmptyString(key)) throw makeError(ERR_NO_KEY, 'api key required')
    const balance = parseDeepseekBalance(
      await requestJson(DEEPSEEK_BALANCE_URL, { Authorization: `Bearer ${key.trim()}` }),
    )
    const snapshot = {
      account: {},
      plan: '',
      status: '',
      billing: 'balance',
      balance,
      today: null,
      month: null,
      platformExpired: false,
      windows: [],
    }
    if (!isNonEmptyString(platformToken)) return snapshot

    const now = Date.now()
    const monthStart = deepseekSchedule.beijingMonthOf(now)
    try {
      const month = await deepseekFetchMonth(platformToken, monthStart.year, monthStart.month, now)
      const today = await deepseekFetchToday(platformToken, now)
      snapshot.month = month
      snapshot.today = today
    } catch (e) {
      // 平台侧失败不影响余额：登录态过期单独标记，其余原因记下错误码让 UI 给一句提示
      if (e.code === ERR_PLATFORM_TOKEN_MISSING || e.code === ERR_PLATFORM_TOKEN_EXPIRED) {
        snapshot.platformExpired = true
      } else {
        snapshot.platformError = e.code || ERR_HTTP
        console.warn('[subscriptions] DeepSeek 平台用量获取失败:', e.code || e.message)
      }
    }
    return snapshot
  },

  async fetchMonth({ platformToken, year, month }) {
    if (!isNonEmptyString(platformToken)) {
      throw makeError(ERR_PLATFORM_TOKEN_MISSING, 'platform token required')
    }
    return deepseekFetchMonth(platformToken, year, month)
  },
}

// ==================== 适配器 ====================

// 窗口时长 → 稳定 key（UI 文案按 key 取，不按中文/英文硬编码）
const windowKeyOf = (durationSeconds) => {
  if (durationSeconds === 18000) return 'session' // 5 小时
  if (durationSeconds === 604800) return 'week'
  if (durationSeconds >= 86400) return `d${Math.round(durationSeconds / 86400)}`
  return `h${Math.round(durationSeconds / 3600)}`
}

const percentOf = (v) => {
  const n = num(v)
  if (n === null) return null
  return Math.max(0, Math.min(100, n))
}

// 通用配置里用户随手填的地址可能没有协议头（api.commandcode.ai/provider/v1），补全再解析
const parseUrl = (value) => {
  if (!isNonEmptyString(value)) return null
  const text = value.trim().replace(/\/+$/, '')
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
  } catch (e) {
    return null
  }
}

// OpenCode Go：GET /zen/go/v1/usage → { usage: { rolling, weekly, monthly } }
// 每窗有 percent（已用百分比）和 resetsAt；percent=0 时上游的 resetsAt 是占位值，丢弃。
const parseOpencodeGoUsage = (body) => {
  const usage = body && body.usage
  const windows = []
  for (const [src, key] of [
    ['rolling', 'session'],
    ['weekly', 'week'],
    ['monthly', 'month'],
  ]) {
    const w = usage && usage[src]
    if (!w || typeof w !== 'object') continue
    const percent = percentOf(w.percent)
    if (percent === null) continue
    windows.push({ key, percent, resetsAt: percent > 0 ? w.resetsAt || null : null })
  }
  if (!windows.length) throw makeError(ERR_EMPTY, 'unexpected usage response')
  return { windows }
}

const commandCodeWindow = (w, key) => {
  if (!w || typeof w !== 'object') return null
  const used = num(w.used)
  const cap = num(w.cap)
  if (used === null || cap === null || cap <= 0) return null
  return { key, percent: percentOf((used / cap) * 100), resetsAt: w.resetAt || null }
}

// Command Code：credits（月额度 + 5h/周窗口）+ subscriptions（周期/套餐）+ summary（本期已花）
const parseCommandCodeQuota = (creditsBody, subscriptionBody, summaryBody) => {
  const credits = creditsBody && creditsBody.credits
  if (!credits || typeof credits !== 'object') throw makeError(ERR_EMPTY, 'missing credits')
  const totalSpent = num(summaryBody && summaryBody.totalCost)
  if (totalSpent === null) throw makeError(ERR_EMPTY, 'missing totalCost')
  const spent = Math.max(0, totalSpent)
  const remaining = ['monthlyCredits', 'purchasedCredits', 'freeCredits'].reduce(
    (sum, k) => sum + Math.max(0, num(credits[k]) || 0),
    0,
  )
  const pool = spent + remaining
  const windows = []
  // 实际响应把 windowLimits 放在 credits 同级；保留嵌套位置兼容已出现过的变体
  const limits = (creditsBody && creditsBody.windowLimits) || credits.windowLimits
  if (limits && limits.limited === true) {
    const fiveHour = commandCodeWindow(limits.fiveHour, 'session')
    const weekly = commandCodeWindow(limits.weekly, 'week')
    if (fiveHour) windows.push(fiveHour)
    if (weekly) windows.push(weekly)
  }
  const sub = subscriptionBody && subscriptionBody.data
  windows.push({
    key: 'month',
    percent: pool > 0 ? percentOf((spent / pool) * 100) : 0,
    resetsAt: (sub && sub.currentPeriodEnd) || null,
  })
  return {
    plan: (sub && sub.planId) || credits.planId || '',
    status: (sub && sub.status) || '',
    periodStart: (sub && sub.currentPeriodStart) || null,
    periodEnd: (sub && sub.currentPeriodEnd) || null,
    windows,
  }
}

const openDesign = {
  id: 'open-design',
  // Better Auth 的 Cookie 域名是 amr-api，页面在 open-design.ai —— 两个域都要找
  cookieHosts: ['amr-api.open-design.ai', 'open-design.ai'],
  cookieNames: ['__Secure-better-auth.session_token'],
  loginUrl: 'https://open-design.ai/cloud/dashboard',
  apiBase: 'https://amr-api.open-design.ai',

  /**
   * 站点的数据分散在 4 个接口，且 workspaceId 不能硬编码：
   *   get-session        → 校验登录态（失效时返回 200 null，不是 401，必须单独判）
   *   workspaces/current → workspaceId / 套餐
   *   billing/summary    → 订阅周期、余额、creditsPerUsd
   *   coding-plan-usage  → 5h / 周 窗口的 usedCredits / limitCredits / resetsAt
   */
  async fetchUsage(cookie) {
    const base = this.apiBase
    const session = await getJson(`${base}/api/auth/get-session`, cookie)
    if (!session || !session.session) {
      throw makeError(ERR_UNAUTHORIZED, 'session expired')
    }
    const workspace = await getJson(`${base}/api/v1/workspaces/current`, cookie)
    const workspaceId = workspace?.workspaceId
    if (!workspaceId) throw makeError(ERR_EMPTY, 'no workspace')

    const timeZone = encodeURIComponent(localTimeZone())
    const summary = await getJson(`${base}/api/v1/billing/summary?timeZone=${timeZone}`, cookie)
    const usage = await getJson(
      `${base}/api/v1/workspaces/${encodeURIComponent(workspaceId)}/billing/coding-plan-usage`,
      cookie,
    )

    const creditsPerUsd = num(summary?.creditsPerUsd) || 10000
    const windows = Array.isArray(usage?.windows)
      ? usage.windows
          .map((w) => ({
            key: windowKeyOf(w.durationSeconds),
            durationSeconds: num(w.durationSeconds),
            usedCredits: num(w.usedCredits),
            limitCredits: num(w.limitCredits),
            remainingCredits: num(w.remainingCredits),
            windowStart: w.windowStart || null,
            resetsAt: w.resetsAt || null,
          }))
          // 短窗口在前（5h 比周更容易用满，用户先看它）
          .sort((a, b) => (a.durationSeconds || 0) - (b.durationSeconds || 0))
      : []

    return {
      workspaceId,
      workspaceName: workspace?.workspaceName || '',
      account: {
        name: session.user?.name || '',
        email: session.user?.email || '',
      },
      plan: summary?.membershipTier || usage?.tier || workspace?.personalMembershipTier || '',
      status: summary?.subscriptionStatus || '',
      creditsPerUsd,
      balanceUsd: num(summary?.balanceUsd),
      consumedTotalUsd: num(summary?.totalConsumedUsd),
      consumedTodayUsd: num(summary?.todayConsumedUsd),
      subscriptionCreditsUsd: num(summary?.subscriptionCreditsUsd),
      periodStart: summary?.subscriptionCurrentPeriodStart || null,
      periodEnd: summary?.subscriptionCurrentPeriodEnd || null,
      cancelAtPeriodEnd: !!summary?.subscriptionCancelAtPeriodEnd,
      eligible: usage?.eligible !== false,
      windows,
    }
  },
}

const OPENCODE_GO_USAGE_URL = 'https://opencode.ai/zen/go/v1/usage'

const opencodeGo = {
  id: 'opencode-go',
  label: 'OpenCode Go',
  authKind: AUTH_API_KEY,
  loginUrl: 'https://opencode.ai/go',
  // 通用配置里把 OpenCode Go 当供应商时填的就是这个接口
  matchesBaseUrl: (baseUrl) => {
    const url = parseUrl(baseUrl)
    return !!url && url.hostname === 'opencode.ai' && url.pathname.startsWith('/zen/go')
  },

  async fetchUsage(credential) {
    const key = typeof credential === 'string' ? credential : credential && credential.key
    if (!isNonEmptyString(key)) throw makeError(ERR_NO_KEY, 'api key required')
    let body
    try {
      body = await requestJson(OPENCODE_GO_USAGE_URL, {
        Authorization: `Bearer ${key.trim()}`,
      })
    } catch (e) {
      // 403 表示 Key 有效但没有 Go 订阅，不能当登录失效
      if (e.code === ERR_UNAUTHORIZED && e.forbidden) {
        throw makeError(ERR_NO_PLAN, 'no OpenCode Go subscription', { status: 403 })
      }
      throw e
    }
    return { account: {}, plan: '', status: '', ...parseOpencodeGoUsage(body) }
  },
}

const COMMAND_CODE_API_BASE = 'https://api.commandcode.ai'

const commandCodeUrl = (pathname, params) => {
  const url = new URL(pathname, COMMAND_CODE_API_BASE)
  for (const [key, value] of params || []) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, value)
    }
  }
  return url.toString()
}

const commandCode = {
  id: 'command-code',
  label: 'Command Code',
  authKind: AUTH_API_KEY,
  loginUrl: 'https://commandcode.ai/settings/keys',
  // 通用配置里的 Command Code 供应商：https://api.commandcode.ai/provider/v1 等
  matchesBaseUrl: (baseUrl) => {
    const url = parseUrl(baseUrl)
    return !!url && url.hostname === 'api.commandcode.ai'
  },

  async fetchUsage(credential) {
    const key = typeof credential === 'string' ? credential : credential && credential.key
    if (!isNonEmptyString(key)) throw makeError(ERR_NO_KEY, 'api key required')
    const auth = { Authorization: `Bearer ${key.trim()}` }
    const get = (pathname, params) => requestJson(commandCodeUrl(pathname, params), auth)

    try {
      const whoami = await get('/alpha/whoami', [['limits', '1']])
      const orgId = whoami && whoami.org && whoami.org.id
      const orgParams = orgId ? [['orgId', orgId]] : []
      const credits = await get('/alpha/billing/credits', orgParams)
      const subscription = await get('/alpha/billing/subscriptions', orgParams)
      const periodStart = subscription && subscription.data && subscription.data.currentPeriodStart
      const summaryParams = []
      if (periodStart) summaryParams.push(['since', periodStart])
      if (orgId) summaryParams.push(['orgId', orgId])
      const summary = await get('/alpha/usage/summary', summaryParams)
      const parsed = parseCommandCodeQuota(credits, subscription, summary)
      return {
        account: {},
        plan: parsed.plan,
        status: parsed.status,
        periodStart: parsed.periodStart,
        periodEnd: parsed.periodEnd,
        windows: parsed.windows,
      }
    } catch (e) {
      // 403 在这里是权限/套餐问题，不是 Key 失效；不能标成「凭证已过期」让用户反复换 Key
      if (e.code === ERR_UNAUTHORIZED && e.forbidden) {
        throw makeError(ERR_HTTP, 'forbidden', { status: 403 })
      }
      throw e
    }
  },
}

const ADAPTERS = {
  [openDesign.id]: openDesign,
  [opencodeGo.id]: opencodeGo,
  [commandCode.id]: commandCode,
  [deepseek.id]: deepseek,
}

const getAdapter = (provider) => ADAPTERS[provider] || null

// 站点展示名（品牌名，不翻译）。新增适配器时在这里补一条。
const PROVIDER_LABELS = {
  'open-design': 'Open Design',
  'opencode-go': 'OpenCode Go',
  'command-code': 'Command Code',
  deepseek: 'DeepSeek',
}
const providerLabelOf = (provider) => PROVIDER_LABELS[provider] || provider || ''

// 供 UI 用：可用站点清单（不含 Cookie 域名等实现细节）
// 适配器带 platformToken 时，编辑弹窗多一个可选的「平台登录态」输入框
const getProviders = () =>
  Object.values(ADAPTERS).map((a) => ({
    id: a.id,
    label: providerLabelOf(a.id),
    loginUrl: a.loginUrl,
    authKind: a.authKind || AUTH_COOKIE,
    optionalPlatformToken: !!a.platformToken,
  }))

// ==================== 存储 ====================

const docId = () => `${DOC_PREFIX}${db.getNativeId()}`

// 文档里有两部分：items 是订阅本身，dismissed 是「自动关联但被用户删掉」的键
// （provider::通用供应商名）。没有 dismissed 的话，删掉的自动条目下次读列表就会复活。
const readDocState = () => {
  try {
    const doc = db.get(docId())
    return {
      items: Array.isArray(doc?.items) ? doc.items : [],
      dismissed: Array.isArray(doc?.dismissed) ? doc.dismissed.filter((d) => typeof d === 'string') : [],
    }
  } catch (e) {
    console.error('[subscriptions] 读取订阅失败:', e)
    return { items: [], dismissed: [] }
  }
}

const readDoc = () => readDocState().items

const writeDocState = ({ items, dismissed }) => {
  const id = docId()
  const doc = { _id: id, nativeId: db.getNativeId(), items, dismissed, updatedAt: Date.now() }
  const existing = db.get(id)
  if (existing) doc._rev = existing._rev
  const res = db.put(doc)
  if (res?.error) throw new Error(res.message || res.error)
  return items
}

const writeDoc = (items) => writeDocState({ items, dismissed: readDocState().dismissed })

// 对外结构：去掉 Cookie / API Key 原文（只留「有没有存」的标记），并补上站点元信息
// peak 在这里按当前时钟重算：峰谷结论不进持久化快照，否则卡片会拿几十分钟前的结论说「峰价」
const publicItem = (item, now = Date.now()) => {
  const adapter = getAdapter(item.provider)
  const authKind = adapter?.authKind || AUTH_COOKIE
  const auto = isAutoItem(item)
  const stored = item.credential || item.cookie
  const snapshot = item.snapshot || null
  return {
    id: item.id,
    provider: item.provider,
    providerLabel: providerLabelOf(item.provider),
    label: item.label || '',
    loginUrl: adapter?.loginUrl || '',
    authKind,
    // 兼容旧字段：hasCookie 在 API Key 条目上表示「已保存凭证」
    hasCookie: !!stored || auto,
    hasCredential: !!stored || auto,
    // 平台登录态（DeepSeek 的 userToken）只说「有没有存」，原文不出 preload
    hasPlatformToken: !!item.platformToken,
    credentialSource: item.credentialSource || (item.cookie ? 'browser' : ''),
    cookieSource: item.cookieSource || '',
    // 由通用配置自动关联的条目：记录来源供应商名，UI 据此提示「去通用配置改 Key」
    commonProvider: item.commonProvider || '',
    // 用户手选的浏览器数据目录（不是敏感信息，回给 UI 才能显示/移除）
    cookieDirs: normalizeDirs(item.cookieDirs),
    snapshot: withLivePeak(snapshot, now),
    lastError: item.lastError || '',
    lastErrorAt: item.lastErrorAt || 0,
    // 渲染层据此显示「登录态/凭证已失效」标签并高亮更新按钮
    cookieExpired: !!item.cookieExpired,
    credentialExpired: !!item.cookieExpired,
    updatedAt: item.updatedAt || 0,
  }
}

// 余额型快照：每次读列表补上当前峰谷（不写回库）。峰谷表未覆盖当前年份时带 warning，
// 让卡片明确提示「节假日白天会被当作峰价」，不静默按峰价算。
let warnedScheduleYear = null
const withLivePeak = (snapshot, now) => {
  if (!snapshot || snapshot.billing !== 'balance') return snapshot
  const warningYear = deepseekSchedule.uncoveredYearAt(now)
  if (warningYear && warnedScheduleYear !== warningYear) {
    warnedScheduleYear = warningYear
    console.warn(
      `[subscriptions] DeepSeek 法定节假日表只覆盖到 ${deepseekSchedule.COVERED_THROUGH_YEAR} 年，` +
        `${warningYear} 年的节假日会按工作日峰价计算`,
    )
  }
  return {
    ...snapshot,
    peak: deepseekSchedule.peakStateAt(now),
    peakWarningYear: warningYear,
  }
}

// ==================== 通用配置联动 ====================
// 通用供应商的 baseUrl 指向 Command Code / OpenCode Go 的接口时，用量页自动出现一条订阅。
// 这条记录不复制 Key：刷新时实时从通用主数据取（在通用里换 Key 无需再到订阅页粘一次），
// 通用里删掉供应商或清空 Key 时，自动条目一起收掉；用户手填过 Key 的条目不再自动管理。

const adapterForCommonProvider = (provider) =>
  provider && isNonEmptyString(provider.baseUrl)
    ? Object.values(ADAPTERS).find(
        (a) => a.authKind === AUTH_API_KEY && a.matchesBaseUrl && a.matchesBaseUrl(provider.baseUrl),
      ) || null
    : null

const linkedCommonProviders = () => {
  let providers = []
  try {
    providers = readCommonProviders().providers || []
  } catch (e) {
    console.error('[subscriptions] 读取通用供应商失败:', e)
    return []
  }
  return providers
    .map((provider) => ({ provider, adapter: adapterForCommonProvider(provider) }))
    .filter(({ provider, adapter }) => adapter && !provider.disabled && isNonEmptyString(provider.apiKey))
    .map(({ provider, adapter }) => ({ adapter, name: provider.name || '' }))
}

const isAutoItem = (item) => item.credentialSource === SOURCE_COMMON

// 自动条目的稳定键：同一服务 + 同一个通用供应商名
const autoKeyOf = (provider, name) => `${provider}::${name}`

const commonProviderKeyOf = (name) => {
  try {
    const provider = (readCommonProviders().providers || []).find((p) => p && p.name === name)
    return provider && isNonEmptyString(provider.apiKey) ? provider.apiKey.trim() : ''
  } catch (e) {
    return ''
  }
}

// 同步自动条目（幂等）：只在真的需要增删时写库，UI 每次读列表都会走到这里。
// 没启用订阅用量时只读不写：用户拒绝了，就不要往库里塞自动条目。
const syncCommonLinks = () => {
  const state = readDocState()
  const items = state.items
  if (!getSubscriptionConsent().enabled) return items
  const linked = linkedCommonProviders()
  // 通用里已经删掉/清空 Key 的供应商，连同「删过」的记号一起清掉：
  // 以后重新在通用里配一次应该能再自动出现，而不是永远被历史删除挡着。
  const linkedKeys = new Set(linked.map((l) => autoKeyOf(l.adapter.id, l.name)))
  const dismissed = state.dismissed.filter((key) => linkedKeys.has(key))
  const kept = items.filter(
    (i) =>
      !isAutoItem(i) ||
      linked.some((l) => l.adapter.id === i.provider && l.name === i.commonProvider),
  )
  const next = [...kept]
  let changed = kept.length !== items.length || dismissed.length !== state.dismissed.length
  for (const { adapter, name } of linked) {
    // 同一服务已有用户自己的条目（手填 Key / Cookie）时，不再插一条自动条目
    if (next.some((i) => i.provider === adapter.id)) continue
    if (dismissed.includes(autoKeyOf(adapter.id, name))) continue
    next.push({
      id: newId(),
      provider: adapter.id,
      label: name,
      commonProvider: name,
      credentialSource: SOURCE_COMMON,
      snapshot: null,
      lastError: '',
      lastErrorAt: 0,
      cookieExpired: false,
      // 0 = 从未刷新过，refreshAll 会立刻查一次
      updatedAt: 0,
    })
    changed = true
  }
  if (!changed) return items
  writeDocState({ items: next, dismissed })
  return next
}

const getSubscriptions = () => {
  // 同一次读列表共用一个时钟：余额型条目的 peak 全按这一瞬间算
  const now = Date.now()
  return syncCommonLinks().map((item) => publicItem(item, now))
}

/**
 * 翻月按需拉取某个月的每日金额（只拉 cost：页面上的月度区只需要金额）。
 * 返回 { year, month, cost, days: [{ date, cost }] }；没有平台登录态时抛
 * platform_token_missing，让 UI 给出「填写平台登录态」的引导而不是一个空图。
 */
const fetchSubscriptionMonth = async ({ id, year, month } = {}) => {
  requireSubscriptionConsent()
  const y = Number(year)
  const m = Number(month)
  if (!Number.isInteger(y) || y < 2000 || y > 2100 || !Number.isInteger(m) || m < 1 || m > 12) {
    throw makeError(ERR_EMPTY, 'invalid year/month')
  }
  const item = readDoc().find((i) => i.id === id)
  if (!item) throw makeError(ERR_EMPTY, 'not found')
  const adapter = getAdapter(item.provider)
  if (!adapter || !adapter.fetchMonth) throw makeError(ERR_EMPTY, 'unsupported provider')
  const platformToken = platformTokenOf(item)
  if (!platformToken) throw makeError(ERR_PLATFORM_TOKEN_MISSING, 'platform token required')
  try {
    return { ...(await adapter.fetchMonth({ platformToken, year: y, month: m })), fetchedAt: Date.now() }
  } catch (e) {
    if (e.code === ERR_HTTP && e.blocked) throw makeError(ERR_PLATFORM_BLOCKED, e.message, { status: 429 })
    throw e
  }
}

const newId = () => `sub_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

// 用户手选的浏览器数据目录：去空、去重、最多 8 条（多余的无意义，且每条都会多试一次钥匙串）
// 手选目录允许来自 pickCookieDir 的系统文件选择器，或位于已知浏览器数据根目录内；
// 渲染层不能凭字符串直接指向任意本机目录。
let approvedCookieDirs = new Set()
const allowedCookieRoots = () => {
  const home = os.homedir()
  const roots = [
    path.join(home, 'Library', 'Application Support'),
    path.join(home, 'AppData', 'Local'),
    path.join(home, 'AppData', 'Roaming'),
    path.join(home, '.config'),
    path.join(home, '.mozilla'),
  ]
  return roots.map((p) => path.resolve(p))
}

const normalizeDirs = (dirs) =>
  Array.from(
    new Set(
      (Array.isArray(dirs) ? dirs : [])
        .map((d) => (typeof d === 'string' ? d.trim() : ''))
        .filter((d) => {
          if (!d || !path.isAbsolute(d)) return false
          const resolved = path.resolve(d)
          if (approvedCookieDirs.has(resolved)) return true
          const filename = path.basename(resolved).toLowerCase()
          if (filename === 'cookies' || filename.endsWith('.sqlite')) return false
          return allowedCookieRoots().some((root) => {
            const rel = path.relative(root, resolved)
            return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
          })
        }),
    ),
  ).slice(0, 8)

const decryptSecret = (encrypted, label) => {
  if (!encrypted) return ''
  try {
    return crypto.decrypt(encrypted)
  } catch (e) {
    console.error(`[subscriptions] 解密${label}失败:`, e)
    return ''
  }
}

// 兼容旧数据的 cookie 字段；新条目统一写 credential
const secretOf = (item) => decryptSecret(item.credential || item.cookie, item.credential ? ' API Key ' : ' Cookie ')

/**
 * 平台登录态归一化：用户在 platform.deepseek.com 的 Local Storage 里复制到的往往不是裸 token，
 * 而是 `{"value":"…","__version":"0"}`（DevTools 的「值」列就是这段 JSON）；也常见再包一层引号的
 * 双层编码、`userToken=` 前缀、整段带首尾引号。整段去当 Bearer 会被平台回 40003，
 * 所以落盘前统一收成一个干净 token，服务层是唯一入口（UI 不做剥离）。
 *
 * 认得出的形状（全部收成同一个 token）：
 *   纯 token / JSON 对象序列化 / 双层编码 JSON / userToken= 前缀 / 整段带引号 / 直接传对象
 * 认不出（空串、`{}`、value 为空或非字符串、截断 JSON）抛 invalid_platform_token，
 * 不允许把整段 JSON 存成登录态。
 */
const normalizePlatformToken = (raw, depth = 0) => {
  if (depth > 4) throw makeError(ERR_INVALID_PLATFORM_TOKEN, 'platform token nested too deep')
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (!Object.prototype.hasOwnProperty.call(raw, 'value')) {
      throw makeError(ERR_INVALID_PLATFORM_TOKEN, 'platform token object has no value')
    }
    return normalizePlatformToken(raw.value, depth + 1)
  }
  if (typeof raw !== 'string') throw makeError(ERR_INVALID_PLATFORM_TOKEN, 'platform token must be a string')
  // 整段粘贴时可能带换行 / 制表符：先去掉所有空白（token 本身不含空白）
  let text = raw.replace(/\s+/g, '')
  if (!text) throw makeError(ERR_INVALID_PLATFORM_TOKEN, 'platform token is empty')
  // DevTools 里可能连着 `userToken=` 一起复制
  text = text.replace(/^userToken=/i, '')
  if (!text) throw makeError(ERR_INVALID_PLATFORM_TOKEN, 'platform token is empty')
  // 只有看起来像 JSON 值时才尝试解析：普通 token 里出现数字/字母不会被误当成 JSON
  const looksJson = text.startsWith('{') || text.startsWith('[') || text.startsWith('"')
  if (!looksJson) return text
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    // 截断的 JSON / 没闭合的引号：宁可直接报格式错误，也不要存成整段
    throw makeError(ERR_INVALID_PLATFORM_TOKEN, 'platform token is not valid JSON')
  }
  // JSON 字符串里可能又套了一层（`"{\"value\":\"…\"}"`）
  if (typeof parsed === 'string') return normalizePlatformToken(parsed, depth + 1)
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return normalizePlatformToken(parsed, depth + 1)
  }
  throw makeError(ERR_INVALID_PLATFORM_TOKEN, 'platform token is not a token')
}

// 「留空 = 沿用已存值」的判定：只有 undefined / null 算「没传这个字段」（UI 空输入框
// 传的就是 undefined）。显式传空串 / 纯空白是用户真粘了东西但认不出，必须走 normalize
// 报 invalid_platform_token，不能静默当成「沿用」——否则用户以为换了登录态其实没换。
const isBlankPlatformToken = (raw) => raw === undefined || raw === null

// DeepSeek 的第二条密钥（platform.deepseek.com 的 userToken）：与 API Key 分开存、分开解密。
// 历史脏数据（库里存的是整段 JSON）在这里再归一化一次：幂等，且不会再拿整段去当 Bearer。
// 认不出时当作没填，让卡片给出「重新粘贴」的引导。
const platformTokenOf = (item) => {
  const raw = decryptSecret(item.platformToken, ' DeepSeek 平台登录态 ')
  if (!raw) return ''
  try {
    return normalizePlatformToken(raw)
  } catch (e) {
    console.warn('[subscriptions] 已存的平台登录态无法识别，按未填写处理')
    return ''
  }
}

// 这条订阅该用哪把 Key：自动条目回通用配置取（本机不存副本），用户条目用本机加密副本
const sourceKeyOf = (item) =>
  isAutoItem(item) ? commonProviderKeyOf(item.commonProvider) : secretOf(item)

// 刷新前把两条密钥拼成适配器契约里的 credential：带 platformToken 的适配器收对象，其余仍是字符串
const credentialFor = (item, adapter, key) =>
  adapter && adapter.platformToken ? { key, platformToken: platformTokenOf(item) } : key

const cookieHeaderOf = (item) => secretOf(item)

/**
 * 把用户手抄的东西规整成一条可用的 Cookie 头。用户在开发者工具里看到的是
 * 名称、值两列，天然会只复制值（stTb6...%3D），也可能整行复制（含名称/分号/引号）：
 *   只有值  → 按适配器的 cookieNames 补上名称（唯一名，不会歧义）
 *   整行   → 去掉首尾引号和可选的「Cookie: 」前缀
 *   有多个名（a=1; b=2）→ 原样保留，反正值本身可能就带 '='
 * 注意 base64 值自己就带 `=` 填充（解码后的 stTb6...wk=），不能拿「含 = 就算带名称」来判断，
 * 否则会把填充符当成名称分隔符。因此只有「恰好缺了预期的那个名称」时才补名。
 */
const normalizeCookieInput = (raw, adapter) => {
  let text = String(raw || '').trim().replace(/^cookie\s*:\s*/i, '')
  // 从浏览器复制时会把整行带引号包起来
  if (/^["'].*["']$/.test(text)) text = text.slice(1, -1).trim()
  if (!text) return ''
  // 单 Cookie 站点：没带名称、也不是多段头 → 直接补上名称
  if (adapter?.cookieNames?.length === 1 && !text.includes(';')) {
    const name = adapter.cookieNames[0]
    if (!text.toLowerCase().startsWith(`${name.toLowerCase()}=`)) text = `${name}=${text}`
  }
  return text
}
// ==================== 查询用量 ====================

const refreshOne = async (item) => {
  const adapter = getAdapter(item.provider)
  if (!adapter) throw makeError(ERR_EMPTY, `unknown provider: ${item.provider}`)
  let credential
  if (adapter.authKind === AUTH_API_KEY) {
    // 自动条目每次刷新都回通用配置取 Key：用户在通用里换了 Key 立即生效
    const key = sourceKeyOf(item)
    if (!key) throw makeError(ERR_NO_KEY, 'api key required')
    // 适配器契约：带第二条密钥的站点收 { key, platformToken }；其余适配器仍按字符串取 key
    credential = credentialFor(item, adapter, key)
  } else {
    credential = cookieHeaderOf(item)
    if (!credential) throw makeError(ERR_UNAUTHORIZED, 'no cookie')
  }
  const snapshot = await adapter.fetchUsage(credential)
  return { ...snapshot, fetchedAt: Date.now() }
}

/**
 * 刷新一条订阅并写回快照。
 * 失败时**不删 Cookie**（多数是断网/接口抽风），只记 lastError；
 * 但 unauthorized 明确说明登录态没了 → 标记 cookieExpired，UI 引导重新登录。
 */
const refreshSubscription = async (id) => {
  requireSubscriptionConsent()
  const items = syncCommonLinks()
  const index = items.findIndex((i) => i.id === id)
  if (index < 0) throw new Error('not found')
  const item = items[index]
  try {
    const snapshot = await refreshOne(item)
    items[index] = {
      ...item,
      snapshot,
      workspaceId: snapshot.workspaceId || item.workspaceId || '',
      lastError: '',
      lastErrorAt: 0,
      cookieExpired: false,
      updatedAt: Date.now(),
    }
    writeDoc(items)
    return publicItem(items[index])
  } catch (e) {
    items[index] = {
      ...item,
      lastError: e.code || 'error',
      lastErrorAt: Date.now(),
      // 只有登录态过期才建议重新抓 Cookie；网络/HTTP 错误不要误导用户去重登
      cookieExpired: e.code === ERR_UNAUTHORIZED,
    }
    writeDoc(items)
    const err = makeError(e.code || ERR_HTTP, e.message)
    err.item = publicItem(items[index])
    throw err
  }
}

// 并发的 refreshAll（UI 进入 + 托盘展开同时触发）不该叠成一堆重复请求：
// 同一时刻只跑一轮，后来的直接拿到当前列表。
let refreshingAll = false

const refreshAll = async ({ force = false } = {}) => {
  requireSubscriptionConsent()
  if (refreshingAll) return getSubscriptions()
  const items = syncCommonLinks()
  const now = Date.now()
  const targets = items.filter(
    (i) => force || !i.updatedAt || now - i.updatedAt > AUTO_REFRESH_MS || i.cookieExpired,
  )
  if (!targets.length) return getSubscriptions()
  refreshingAll = true
  const results = []
  try {
    for (const item of targets) {
      try {
        results.push(await refreshSubscription(item.id))
      } catch (e) {
        results.push(e.item || publicItem(item))
      }
    }
  } finally {
    refreshingAll = false
  }
  return getSubscriptions()
}

// ==================== Cookie 获取 ====================

// 单次扫描上限：钥匙串授权框没人点时，浏览器侧的单个超时是 5s，但连锁等待可能更长。
// 到点还没回结果就放弃这一轮（返回 timeout），绝不让一条链挂死 UI。
const CAPTURE_TIMEOUT_MS = 25 * 1000
// 环境变量只给冒烟测试把 25s 压到毫秒级用，生产不设。
const captureTimeoutMs = () => {
  const override = Number(process.env.CCCONFIG_COOKIE_CAPTURE_TIMEOUT_MS)
  return Number.isFinite(override) && override > 0 ? override : CAPTURE_TIMEOUT_MS
}
// 探测缓存：同一 provider + customDirs + preferredBrowser 的成功结果 30 秒内直接复用，
// 避免用户连点「添加 / 编辑」时反复扫盘。失败结果不缓存（用户可能刚在浏览器里登录完）。
const CAPTURE_CACHE_TTL_MS = 30 * 1000
const captureCache = new Map() // cacheKey -> { at, result }
// 同一 provider 同时只允许一个扫描在跑：后来的请求排队，前一个完成后先看缓存能不能直接复用，
// 不能才自己再扫（仍然串行）。扫描争抢的是全局资源（钥匙串弹框、sqlite 临时副本），
// 并行只会更慢，还可能出现多个子进程。
const captureQueues = new Map() // provider -> 队列尾巴（永远不会 reject）

const captureCacheKeyOf = (provider, customDirs, preferredBrowser) =>
  `${provider}|${(customDirs || []).join('\n')}|${preferredBrowser || ''}`

const freshCaptureCache = (key) => {
  const entry = captureCache.get(key)
  if (!entry) return null
  if (Date.now() - entry.at > CAPTURE_CACHE_TTL_MS) {
    captureCache.delete(key)
    return null
  }
  return entry.result
}

const enqueueCapture = (provider, job) => {
  const prev = captureQueues.get(provider) || Promise.resolve()
  const run = prev.then(job, job)
  const tail = run.then(
    () => {},
    () => {},
  )
  captureQueues.set(provider, tail)
  tail.then(() => {
    if (captureQueues.get(provider) === tail) captureQueues.delete(provider)
  })
  return run
}

/**
 * 真正的扫描：把参数交给独立的采集 worker 跑 findCookies。
 * 返回 findCookies 的原始结果；超时/起进程失败也以普通对象返回，由上层整形。
 */
const scanInWorker = (payload) =>
  new Promise((resolve) => {
    let runner = null
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        if (runner) runner.terminate()
      } catch {
        /* ignore */
      }
      resolve(value)
    }
    const timer = setTimeout(() => finish({ timeout: true }), captureTimeoutMs())
    try {
      runner = createWorkerRunner(resolveWorkerPath('cookie-worker.js'), {
        forceChild: process.env.CCCONFIG_COOKIE_WORKER_TRANSPORT === 'child',
        label: 'cookie',
      })
    } catch (e) {
      finish({ error: `worker_unavailable: ${(e && e.message) || e}` })
      return
    }
    // worker 每任务一个：扫描是一次性的重活，复用线程反而要处理上一次的钥匙串状态
    runner.on('message', (msg) => {
      if (!msg || msg.id !== 1) return
      if (msg.ok) finish(msg.result || {})
      else finish({ error: msg.error || 'scan_failed' })
    })
    runner.on('error', (e) => finish({ error: (e && e.message) || 'worker_error' }))
    runner.on('exit', (code) => finish({ error: `worker_exit_${code}` }))
    try {
      runner.postMessage({
        id: 1,
        hosts: payload.hosts,
        names: payload.names,
        customDirs: payload.customDirs,
        preferredBrowser: payload.preferredBrowser,
      })
    } catch (e) {
      finish({ error: (e && e.message) || 'worker_post_failed' })
    }
  })

// 单测注入点：替换「起 worker 跑 findCookies」这一步（不导出给渲染层）。
// 生产路径永远是 scanInWorker（它自己带超时并会 terminate worker）；注入的假扫描
// 也要同样受上限约束，否则测试里一个忘记加超时的假函数就能挂死调用方。
let captureScanner = null
const withCaptureTimeout = (promise) =>
  new Promise((resolve) => {
    let done = false
    const timer = setTimeout(() => {
      if (done) return
      done = true
      resolve({ timeout: true })
    }, captureTimeoutMs())
    Promise.resolve(promise).then(
      (value) => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve({ error: (error && error.message) || 'scan_failed' })
      },
    )
  })
const runCaptureScan = (payload) =>
  captureScanner ? withCaptureTimeout(captureScanner(payload)) : scanInWorker(payload)

/**
 * 从本机浏览器读 Cookie（异步：扫描在独立 worker 里跑，主线程不再被占住）。
 *
 * 桌面版 bridge 对返回 Promise 的方法走异步任务通道，所以这里声明成 async 后
 * WebView 只等「函数调用 + 判定 thenable」这一小段；uTools 版直接 await 即可，语义一致。
 *
 * customDirs：用户手选的浏览器数据目录，优先级高于内置清单（读不到时的补救手段）。
 * preferredBrowser：这条订阅上次命中的浏览器（cookieSource），先试它。
 */
const captureCookie = async (provider, { customDirs = [], preferredBrowser = '' } = {}) => {
  requireSubscriptionConsent()
  const adapter = getAdapter(provider)
  if (!adapter) return { found: false, error: 'unknown_provider' }
  if (adapter.authKind === AUTH_API_KEY) return { found: false, error: 'api_key_provider' }
  const dirs = Array.isArray(customDirs) ? customDirs : []
  const preferred = typeof preferredBrowser === 'string' ? preferredBrowser : ''

  const key = captureCacheKeyOf(provider, dirs, preferred)
  const cached = freshCaptureCache(key)
  if (cached) return cached

  // 同一 provider 已经排了扫描：先等它跑完（串行），完成后按本次参数看缓存能不能复用；
  // 参数完全一致就直接拿结论，否则自己再扫一次 —— 但队列保证不会叠成多个子进程。
  const runScan = async () => {
    const after = freshCaptureCache(key)
    if (after) return after
    const raw = await runCaptureScan({
      hosts: adapter.cookieHosts,
      names: adapter.cookieNames,
      customDirs: dirs,
      preferredBrowser: preferred,
    })
    if (raw && raw.timeout) return { found: false, error: ERR_TIMEOUT }
    if (!raw || raw.error) {
      return { found: false, error: 'scan_failed', keychainBlocked: '', browsers: [] }
    }
    const hit = (raw.cookies || []).find((c) => adapter.cookieNames.includes(c.name))
    if (!hit) {
      return {
        found: false,
        appBound: !!raw.appBound,
        supported: !!raw.supported,
        // 钥匙串授权框没被点允许时，macOS 只能读到密文 → UI 要专门提示「去点允许」
        keychainBlocked: raw.keychainBlocked || '',
        browsers: Array.isArray(raw.cookies) ? raw.cookies.map((c) => c.browser) : [],
      }
    }
    return {
      found: true,
      browser: hit.browser,
      // 完整 Cookie 头：目前只有一个会话 Cookie，但保留通用形状（多 Cookie 站点不需要改结构）
      header: `${hit.name}=${hit.value}`,
      keychainBlocked: raw.keychainBlocked || '',
    }
  }

  const result = await enqueueCapture(provider, runScan)
  // 只缓存成功：失败可能是「刚登录完还没刷新」或钥匙串没点，用户马上重试应该真的重扫
  if (result.found) captureCache.set(key, { at: Date.now(), result })
  else captureCache.delete(key)
  return result
}

/**
 * 让用户手选一个浏览器数据目录（浏览器清单之外的兜底）。
 * 返回 {ok, dir, kind, name, dbCount} 或 {ok:false, canceled:true}；
 * 目录存在但没有 Cookie 库时 ok:false + kind:'unknown'，UI 据此提示选错了。
 */
// 声明成 async：桌面版 bridge 因此走异步任务通道（不阻塞 WebView），
// uTools 版直接 await 一个同步就能拿到的结果，两边语义一致。
const pickCookieDir = async () => {
  requireSubscriptionConsent()
  let picked = null
  try {
    picked = window.utools.showOpenDialog({
      title: t('service.subscription.pickDirTitle'),
      properties: ['openDirectory'],
      buttonLabel: t('service.subscription.pickDirConfirm'),
    })
  } catch (e) {
    console.error('[subscriptions] 选择目录失败:', e)
    return { ok: false, error: 'dialog_failed' }
  }
  const dir = Array.isArray(picked) ? picked[0] : picked
  if (!dir) return { ok: false, canceled: true }
  const info = inspectDir(dir)
  if (!info.ok) return { ok: false, dir, kind: info.kind || 'unknown', error: 'no_cookie_db' }
  const resolved = path.resolve(dir)
  try {
    if (!fs.statSync(resolved).isDirectory()) {
      return { ok: false, dir, kind: info.kind || 'unknown', error: 'no_cookie_db' }
    }
  } catch (e) {
    return { ok: false, dir, kind: info.kind || 'unknown', error: 'no_cookie_db' }
  }
  approvedCookieDirs.add(resolved)
  return { ok: true, dir: resolved, kind: info.kind, name: info.name, dbCount: info.dbCount }
}

// 打开系统默认浏览器让用户登录（登录完回来点「读取 Cookie」即可）
const openLogin = (provider) => {
  const adapter = getAdapter(provider)
  if (!adapter) return false
  try {
    window.utools.shellOpenExternal(adapter.loginUrl)
    return true
  } catch (e) {
    console.error('[subscriptions] 打开登录页失败:', e)
    return false
  }
}

// ==================== 增删改 ====================

/**
 * 添加订阅。
 * Cookie 型：cookie 可以不传 → 自动从本机浏览器读；读不到就报 not_found。
 * API Key 型：必须传 apiKey（与手填 Cookie 一样，由用户粘贴一次后加密保存）。
 */
const addSubscription = async ({
  provider,
  label,
  cookie,
  cookieSource,
  cookieDirs,
  apiKey,
  platformToken,
} = {}) => {
  requireSubscriptionConsent()
  const adapter = getAdapter(provider)
  if (!adapter) throw makeError(ERR_EMPTY, 'unknown_provider')

  // 手动添加同服务的订阅时替换掉「通用配置自动关联」的那条：
  // 否则同一个服务会出现两张卡片，用户也分不清哪张才是自己填的 Key。
  const existing = readDoc()
  const autoItem = existing.find((i) => i.provider === provider && isAutoItem(i))
  const items = autoItem ? existing.filter((i) => i !== autoItem) : existing

  if (adapter.authKind === AUTH_API_KEY) {
    const key = String(apiKey || '').trim()
    if (!key) throw makeError(ERR_NO_KEY, 'api key required')
    // 平台登录态先归一化再加密：整段 JSON 存下来只会让平台回 40003
    const platformSecret = adapter.platformToken && !isBlankPlatformToken(platformToken)
      ? normalizePlatformToken(platformToken)
      : ''
    // 先查一次：Key 无效就不该存进去，避免列表里多一条永远失败的记录
    const credential = adapter.platformToken ? { key, platformToken: platformSecret } : key
    const snapshot = await adapter.fetchUsage(credential)
    const item = {
      id: newId(),
      provider,
      label: label || snapshot.account?.email || '',
      credential: crypto.encrypt(key),
      credentialSource: 'manual',
      snapshot: { ...snapshot, fetchedAt: Date.now() },
      lastError: '',
      lastErrorAt: 0,
      cookieExpired: false,
      updatedAt: Date.now(),
    }
    if (platformSecret) item.platformToken = crypto.encrypt(platformSecret)
    items.push(item)
    writeDoc(items)
    return publicItem(item)
  }

  const dirs = normalizeDirs(cookieDirs)
  // 手抄的 Cookie 先规整（去掉引号/前缀，只有值时补全名称）
  let header = cookie ? normalizeCookieInput(cookie, adapter) : ''
  let source = cookieSource || ''
  if (!header) {
    const captured = await captureCookie(provider, { customDirs: dirs })
    if (!captured.found) {
      const err = makeError(captured.error || 'not_found', 'cookie not found')
      err.appBound = captured.appBound
      err.keychainBlocked = captured.keychainBlocked || ''
      throw err
    }
    header = captured.header
    source = captured.browser || ''
  }
  if (!/^[^=;]+=[^;]*/.test(header)) throw makeError(ERR_INVALID_COOKIE, 'invalid cookie')
  // 外部传入的 Cookie 不来自浏览器读取 → 记「手动」，避免界面显示成「从某个浏览器读到」
  if (!source) source = SOURCE_MANUAL

  // 先查一次：Cookie 无效就不该存进去，避免列表里多一条永远显示「未登录」的记录
  const snapshot = await adapter.fetchUsage(header)

  const item = {
    id: newId(),
    provider,
    label: label || snapshot.account?.email || '',
    cookie: crypto.encrypt(header),
    cookieSource: source,
    cookieDirs: dirs,
    workspaceId: snapshot.workspaceId || '',
    snapshot: { ...snapshot, fetchedAt: Date.now() },
    lastError: '',
    lastErrorAt: 0,
    cookieExpired: false,
    updatedAt: Date.now(),
  }
  items.push(item)
  writeDoc(items)
  return publicItem(item)
}

const updateSubscription = async ({ id, label, cookie, cookieSource, cookieDirs, apiKey, platformToken } = {}) => {
  const items = readDoc()
  const index = items.findIndex((i) => i.id === id)
  if (index < 0) throw new Error('not found')
  const item = { ...items[index] }
  if (typeof label === 'string') item.label = label
  if (cookieDirs !== undefined) item.cookieDirs = normalizeDirs(cookieDirs)

  if (item.provider && getAdapter(item.provider)?.authKind === AUTH_API_KEY) {
    const adapter = getAdapter(item.provider)
    // 两条密钥分别可改：留空 = 沿用已存值（与「编辑时留空表示沿用」的交互一致）
    const nextKey = typeof apiKey === 'string' && apiKey.trim() ? apiKey.trim() : ''
    // 平台登录态与 addSubscription 共用同一个归一化入口；`{}` / 截断 JSON 这类认不出的
    // 输入要报 invalid_platform_token，不能静默当成「留空沿用旧值」。
    const nextPlatform =
      adapter.platformToken && !isBlankPlatformToken(platformToken)
        ? normalizePlatformToken(platformToken)
        : ''
    if (nextKey || nextPlatform) {
      requireSubscriptionConsent()
      if (nextKey) {
        item.credential = crypto.encrypt(nextKey)
        item.credentialSource = 'manual'
        // 用户自己粘了 Key → 这条不再跟随通用配置，避免通用里一改就把它覆盖掉
        item.commonProvider = ''
      }
      if (nextPlatform) item.platformToken = crypto.encrypt(nextPlatform)
      // 自动条目本机没有 Key 副本：优先用本次粘贴的，其次回通用配置取
      const key = nextKey || sourceKeyOf(item)
      if (!key) throw makeError(ERR_NO_KEY, 'api key required')
      const credential = adapter.platformToken
        ? { key, platformToken: nextPlatform || platformTokenOf(item) }
        : key
      item.snapshot = { ...(await adapter.fetchUsage(credential)), fetchedAt: Date.now() }
      item.lastError = ''
      item.lastErrorAt = 0
      item.cookieExpired = false
      item.updatedAt = Date.now()
    }
    items[index] = item
    writeDoc(items)
    return publicItem(item)
  }

  if (cookie) {
    requireSubscriptionConsent()
    const adapter = getAdapter(item.provider)
    if (!adapter) throw makeError(ERR_EMPTY, 'unknown_provider')
    const header = normalizeCookieInput(cookie, adapter)
    if (!/^[^=;]+=[^;]*/.test(header)) throw makeError(ERR_INVALID_COOKIE, 'invalid cookie')
    item.cookie = crypto.encrypt(header)
    item.cookieSource = cookieSource || SOURCE_MANUAL
    item.snapshot = { ...(await adapter.fetchUsage(header)), fetchedAt: Date.now() }
    item.lastError = ''
    item.lastErrorAt = 0
    item.cookieExpired = false
    // 只改名字不算「取数」，不碰 updatedAt：它同时是自动刷新的节流基准，
    // 改名顺手把它推后会让用量白白陈旧 5 分钟。
    item.updatedAt = Date.now()
  }
  items[index] = item
  writeDoc(items)
  return publicItem(item)
}

const deleteSubscription = (id) => {
  const state = readDocState()
  const target = state.items.find((i) => i.id === id)
  const items = state.items.filter((i) => i.id !== id)
  let dismissed = state.dismissed
  // 删掉的条目对应的通用供应商也要记下来：否则通用里还配着 Key，下次读列表又自动冒出来
  const linked = target
    ? linkedCommonProviders().filter((l) => l.adapter.id === target.provider)
    : []
  const keys = linked.map((l) => autoKeyOf(l.adapter.id, l.name))
  if (target && isAutoItem(target)) keys.push(autoKeyOf(target.provider, target.commonProvider))
  if (keys.length) dismissed = Array.from(new Set([...dismissed, ...keys]))
  writeDocState({ items, dismissed })
  return getSubscriptions()
}

/**
 * 用新 Cookie 换掉过期的登录态（UI 上的「重新登录」按钮）。
 * 与 updateSubscription 的区别：这里强制重新读浏览器 Cookie。
 */
const reloginSubscription = async (id) => {
  const items = readDoc()
  const item = items.find((i) => i.id === id)
  if (!item) throw makeError(ERR_EMPTY, 'not found')
  if (getAdapter(item.provider)?.authKind === AUTH_API_KEY) {
    throw makeError(ERR_MANUAL_ONLY, 'api key must be updated manually')
  }
  // 上次命中的浏览器优先：用户重新登录多半还是在同一个浏览器里
  const captured = await captureCookie(item.provider, {
    customDirs: normalizeDirs(item.cookieDirs),
    preferredBrowser: item.cookieSource === SOURCE_MANUAL ? '' : item.cookieSource || '',
  })
  if (!captured.found) throw makeError(captured.error || 'not_found', 'cookie not found')
  return updateSubscription({ id, cookie: captured.header, cookieSource: captured.browser || '' })
}

// ==================== 托盘菜单 ====================

const fmtUsd = (credits, creditsPerUsd) => {
  if (credits === null || credits === undefined) return ''
  const rate = creditsPerUsd || 10000
  return `$${(credits / rate).toFixed(2)}`
}

// 窗口名（5 小时 / 本周）；未知时长（如 d3）回落到原始 key，不留 i18n 路径
const windowLabelOf = (key) => {
  const text = t(`service.subscription.window.${key}`)
  return text.startsWith('service.subscription.') ? key : text
}

// 剩余百分比：托盘和卡片都按「还剩多少」说话，用户关心的是余额不是已消耗。
// API Key 型供应商返回的是已用 percent；credits 型（open-design）仍按 used/limit 换算。
const remainingPercentOf = (w) => {
  const percent = num(w?.percent)
  if (percent !== null) return Math.max(0, Math.min(100, Math.round(100 - percent)))
  const used = num(w?.usedCredits) || 0
  const limit = num(w?.limitCredits) || 0
  if (limit <= 0) return 0
  return Math.max(0, Math.min(100, Math.round(((limit - used) / limit) * 100)))
}

const formatReset = (iso) => {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const minutes = Math.round((ts - Date.now()) / 60000)
  if (minutes <= 0) return t('service.subscription.resetSoon')
  if (minutes < 60) return t('service.subscription.resetInMinutes', { n: minutes })
  const hours = Math.round(minutes / 60)
  if (hours < 48) return t('service.subscription.resetInHours', { n: hours })
  return t('service.subscription.resetInDays', { n: Math.round(hours / 24) })
}

/**
 * 共享面板用的数据（`shared/panel/panel.html` 直接渲染，不再拼成菜单文本）。
 * 文案仍在 sidecar 侧本地化好，且**只读缓存快照、不发网络请求**：
 * 弹窗打开时先渲染这份缓存，再用异步通道 refreshSubscriptions 刷新后原地更新。
 *
 * 每条返回：
 *   title   「站点品牌 · 套餐」（来源第一要素，用户要能看出是哪个服务）
 *   email   账号邮箱（没有则为空串）
 *   state   'ok' | 'expired' | 'nodata'
 *   windows [{ key, label, percent }] —— percent 是**剩余**百分比，进度条按它画
 *   message 过期 / 无数据时给用户看的提示（已本地化）
 * 余额型条目（billing='balance'）没有窗口，返回原始金额给面板自己排版：
 *   balance { currency, amount } / today { currency, amount } | null / peak { isPeak, nextChangeAt }
 * 文案在面板侧（native.json 的 tray 子树），这里只给数字，避免同一个数字两处各写一套格式。
 * 不再显示金额与重置时间 —— 配额型托盘里只要「还剩多少」。
 */
const trayBalanceOf = (item, snap, now) => {
  const total = num(snap?.balance?.total)
  const currency = snap?.balance?.currency || 'CNY'
  const hasPlatform = !!item.platformToken && !snap?.platformExpired
  const todayCost = hasPlatform && snap?.today ? num(snap.today.cost) : null
  return {
    balance: total === null ? null : { currency, amount: total },
    today: todayCost === null ? null : { currency, amount: todayCost },
    peak: deepseekSchedule.peakStateAt(now),
  }
}

const getSubscriptionsTray = () => {
  const items = syncCommonLinks()
  const now = Date.now()
  return items.map((item) => {
    const snap = item.snapshot || null
    const providerLabel = providerLabelOf(item.provider)
    const plan = snap?.plan || ''
    const title = plan ? `${providerLabel} · ${plan}` : providerLabel
    const email = snap?.account?.email || ''
    if (item.cookieExpired) {
      return {
        id: item.id,
        title,
        email,
        state: 'expired',
        windows: [],
        message: t('service.subscription.trayExpired'),
      }
    }
    if (!snap) {
      return {
        id: item.id,
        title,
        email,
        state: 'nodata',
        windows: [],
        message: t('service.subscription.trayNoData'),
      }
    }
    // 余额型：有余额就是 ok，不因为「没有 windows」退化成 nodata
    if (snap.billing === 'balance') {
      const lines = trayBalanceOf(item, snap, now)
      return {
        id: item.id,
        title,
        email,
        billing: 'balance',
        state: snap.balance ? 'ok' : 'nodata',
        balance: lines.balance,
        today: lines.today,
        peak: lines.peak,
        windows: [],
        message: snap.balance ? '' : t('service.subscription.trayNoData'),
      }
    }
    const windows = Array.isArray(snap.windows)
      ? snap.windows
          .filter((w) => w && w.key)
          .map((w) => ({
            key: w.key,
            label: windowLabelOf(w.key),
            percent: remainingPercentOf(w),
          }))
      : []
    return {
      id: item.id,
      title,
      email,
      state: windows.length ? 'ok' : 'nodata',
      windows,
      message: windows.length ? '' : t('service.subscription.trayNoData'),
    }
  })
}

module.exports = {
  getProviders,
  getSubscriptionConsent,
  setSubscriptionConsent,
  getSubscriptions,
  addSubscription,
  updateSubscription,
  deleteSubscription,
  refreshSubscription,
  refreshAll,
  reloginSubscription,
  captureCookie,
  pickCookieDir,
  openLogin,
  getSubscriptionsTray,
  fetchSubscriptionMonth,
  AUTO_REFRESH_MS,
  // 冒烟测试用
  _internal: {
    windowKeyOf,
    formatReset,
    readDoc,
    writeDoc,
    readDocState,
    writeDocState,
    syncCommonLinks,
    linkedCommonProviders,
    adapterForCommonProvider,
    cookieHeaderOf,
    platformTokenOf,
    remainingPercentOf,
    normalizeCookieInput,
    parseOpencodeGoUsage,
    parseCommandCodeQuota,
    parseDeepseekBalance,
    parseDeepseekCost,
    parseDeepseekTokens,
    publicItem,
    withLivePeak,
    normalizePlatformToken,
    AUTH_COOKIE,
    AUTH_API_KEY,
    SOURCE_MANUAL,
    SOURCE_COMMON,
    ERR_PLATFORM_BLOCKED,
    ERR_PLATFORM_TOKEN_MISSING,
    ERR_PLATFORM_TOKEN_EXPIRED,
    ERR_INVALID_PLATFORM_TOKEN,
    ERR_TIMEOUT,
    CAPTURE_TIMEOUT_MS,
    // 测试注入：替换 worker 扫描（不影响生产路径）与清空探测缓存
    setCaptureScanner: (fn) => {
      captureScanner = fn
    },
    clearCaptureCache: () => {
      captureCache.clear()
      captureQueues.clear()
    },
  },
}
