// DeepSeek 取数解析单测：node tests/smoke-deepseek-parse.cjs
//
// 覆盖余额接口、平台私有接口（cost / amount）的新旧两种响应形状、金额字符串、
// 负债余额，以及 40002 / 40003 / 429 HTML 三类失败。全部离线：
// 用 require.cache 注入一个假的 node:https，按 URL 返回 fixture。
const path = require('node:path')
const https = require('node:https')

process.env.CCCONFIG_LOCALE = process.env.CCCONFIG_LOCALE || 'zh-CN'

// ---- window.utools 内存桩（服务模块加载前就位）----
const store = new Map()
global.window = {
  utools: {
    getNativeId: () => 'deepseek-parse-native',
    db: {
      get: (id) => {
        const doc = store.get(id)
        return doc ? JSON.parse(JSON.stringify(doc)) : null
      },
      put: (doc) => {
        store.set(doc._id, doc)
        return { ok: true }
      },
      remove: (id) => {
        store.delete(id)
        return { ok: true }
      },
    },
    shellOpenExternal: () => {},
  },
}

// ---- 假 https：按 URL 前缀决定返回哪份 fixture ----
// node:https 是内置模块，require.cache 注入不生效（cache 里没有内置条目）；
// 直接替换导出对象上的 get 才能拦住服务模块里的 https.get。
const routes = []
https.get = (target, options, callback) => {
  const url = typeof target === 'string' ? target : target.href || String(target)
  const match = routes.find((r) => (typeof r.match === 'function' ? r.match(url) : url.startsWith(r.match)))
  const req = {
    on: (event, handler) => {
      if (event === 'error') req._onError = handler
      return req
    },
    destroy: () => {},
  }
  // 异步回调，模拟真实请求
  setTimeout(() => {
    if (!match) {
      if (req._onError) req._onError(Object.assign(new Error('no route'), { code: 'ENOENT' }))
      return
    }
    const res = {
      statusCode: match.status,
      setEncoding: () => {},
      on: (event, handler) => {
        if (event === 'data') handler(match.body)
        if (event === 'end') handler()
        return res
      },
    }
    callback(res)
  }, 0)
  return req
}

const subs = require('../public/preload/services/subscriptions')
const parse = subs._internal
subs.setSubscriptionConsent(true)

let passed = 0
let failed = 0
const ok = (cond, name) => {
  if (cond) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failed++
    console.error(`  ✗ ${name}`)
  }
}
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), `${name}（got=${JSON.stringify(a)} want=${JSON.stringify(b)}）`)

const route = (match, status, body) => routes.unshift({ match, status, body: typeof body === 'string' ? body : JSON.stringify(body) })
// 同一条 cost 端点在不同时间范围返回不同数据（今日请求是单日区间）
const costRoute = (bizData, predicate) =>
  route((url) => url.includes('/cost') && (!predicate || predicate(url)), 200, envelope(bizData))
const reset = () => routes.splice(0, routes.length)
// 平台接口的成功信封：{ code: 0, data: { biz_code: 0, biz_data: … } }
const envelope = (bizData) => ({ code: 0, data: { biz_code: 0, biz_data: bizData } })

// 实测响应：余额为负、is_available=false、金额全是字符串
const BALANCE = {
  is_available: false,
  balance_infos: [
    { currency: 'CNY', total_balance: '-0.06', granted_balance: '0.00', topped_up_balance: '-0.06' },
  ],
}
const DEEPSEEK_KEY = 'sk-test-deepseek'
const PLATFORM_TOKEN = 'test-user-token'

const deepseekAdapter = () => subs.getProviders().find((p) => p.id === 'deepseek')

// ==================== 1. 余额解析 ====================
console.log('1. 余额解析（公开接口）')
const balance = parse.parseDeepseekBalance(BALANCE)
eq(balance.currency, 'CNY', '币种透传')
eq(balance.total, -0.06, '负数余额保留（欠费）')
eq(balance.granted, 0, '赠送金额从字符串转数字')
eq(balance.toppedUp, -0.06, '充值金额从字符串转数字')
eq(balance.available, false, 'is_available=false 透传')

eq(parse.parseDeepseekBalance({ balance_infos: [{ currency: 'USD', total_balance: '1.5' }] }).currency, 'USD', '非 CNY 币种也接受')

let missing = ''
try {
  parse.parseDeepseekBalance({ balance_infos: [] })
} catch (e) {
  missing = e.code
}
eq(missing, 'empty', '没有 balance_infos 报 empty')

// ==================== 2. 平台 cost 新族 ====================
console.log('2. 平台 cost：新族（start/end）')
const newFamily = {
  data: [
    {
      currency: 'CNY',
      series: [
        {
          model: 'deepseek-flash',
          buckets: [
            { time: '2026-12-04', cost: '0.12' },
            { time: '2026-12-05', cost: 0.5 },
          ],
        },
        {
          model: 'deepseek-v4-pro',
          buckets: [{ time: '2026-12-05', cost: '0.25' }],
        },
      ],
    },
  ],
}
const costNew = parse.parseDeepseekCost(newFamily, '2026-12-05')
eq(costNew.total, 0.87, '新族金额合计（字符串 + 数字混排）')
eq(costNew.days, [
  { date: '2026-12-04', cost: 0.12 },
  { date: '2026-12-05', cost: 0.75 },
], '同一天多个模型合并成一条')

// 变体：series 直接挂在 biz_data 下
const seriesVariant = {
  series: [{ model: 'x', buckets: [{ time: '2026-12-05T08:00:00Z', cost: '0.4' }] }],
}
const costVariant = parse.parseDeepseekCost(seriesVariant, null)
eq(costVariant.total, 0.4, 'series 直接挂在 biz_data 下的变体也能解析')
eq(costVariant.days, [{ date: '2026-12-05', cost: 0.4 }], 'ISO 时间归到北京时间那一天')

// 空月份：信封认得但没有金额 → 0，不报错
const costEmpty = parse.parseDeepseekCost({ data: [] }, '2026-12-05')
eq(costEmpty.total, 0, '当月没有消耗返回 0')
eq(costEmpty.days, [], '没有消耗时不给每日条目')

// ==================== 3. 平台 cost 旧族 ====================
console.log('3. 平台 cost：旧族（month/year）')
const oldFamily = {
  days: [
    { date: '2026-12-01', data: [{ model: 'deepseek-flash', usage: [{ amount: '0.30' }] }] },
    { date: '2026-12-02', data: [{ model: 'deepseek-flash', usage: [{ amount: 0.2 }] }] },
  ],
}
const costOld = parse.parseDeepseekCost(oldFamily, null)
eq(costOld.total, 0.5, '旧族字符串金额合计')
eq(costOld.days.map((d) => d.date), ['2026-12-01', '2026-12-02'], '旧族按 days[].date 归档')

// ==================== 4. 平台 amount（token）====================
console.log('4. 平台 amount：token 累计')
const amountBody = {
  series: [
    {
      model: 'deepseek-flash',
      buckets: [
        { time: '2026-12-05', usage: { PROMPT_CACHE_HIT_TOKEN: 10, PROMPT_CACHE_MISS_TOKEN: '20', RESPONSE_TOKEN: 30, REQUEST: 4 } },
        { time: '2026-12-05', usage: { PROMPT_CACHE_HIT_TOKEN: 5 } },
      ],
    },
  ],
}
eq(parse.parseDeepseekTokens(amountBody), 65, '三类 token 累加，REQUEST 不计入')
eq(parse.parseDeepseekTokens({ series: [] }), null, '没有 usage 时返回 null（区分「0 token」与「没数据」）')

// ==================== 5. 请求层错误分支 ====================
console.log('5. 请求层：凭证与拦截')
const callBalance = async (status, body) => {
  reset()
  route('https://api.deepseek.com/user/balance', status, body)
  const provider = deepseekAdapter()
  try {
    await subs.addSubscription({ provider: 'deepseek', label: 'x', apiKey: DEEPSEEK_KEY })
    return { ok: true, provider }
  } catch (e) {
    return { ok: false, code: e.code, provider }
  }
}

;(async () => {
  // 40002：没有 token
  reset()
  route('https://api.deepseek.com/user/balance', 200, BALANCE)
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/cost', 200, {
    code: 40002,
    msg: 'Missing Token',
    data: null,
  })
  let item
  try {
    item = await subs.addSubscription({ provider: 'deepseek', label: 'DeepSeek', apiKey: DEEPSEEK_KEY, platformToken: PLATFORM_TOKEN })
  } catch (e) {
    item = { error: e.code }
  }
  ok(!item.error, '40002 不影响余额条目的创建（余额先拿到）')
  eq(item.snapshot?.platformExpired, true, '40002 标记 platformExpired')
  eq(item.snapshot?.balance?.total, -0.06, '余额仍在')
  eq(item.snapshot?.today, null, '40002 不返回假的今日消耗')
  eq(item.hasPlatformToken, true, 'hasPlatformToken 反映已存平台登录态')
  ok(!('platformToken' in item), '对外结构不含平台登录态原文')

  // 40003：token 过期
  reset()
  route('https://api.deepseek.com/user/balance', 200, BALANCE)
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/cost', 200, {
    code: 40003,
    msg: 'Authorization Failed',
    data: null,
  })
  const expiredItem = await subs.addSubscription({ provider: 'deepseek', label: 'DeepSeek', apiKey: DEEPSEEK_KEY, platformToken: PLATFORM_TOKEN })
  eq(expiredItem.snapshot.platformExpired, true, '40003 标记 platformExpired')
  eq(expiredItem.snapshot.today, null, '40003 不给今日消耗')

  // 429：边缘拦截，不能当成凭证失效
  reset()
  route('https://api.deepseek.com/user/balance', 200, BALANCE)
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/cost', 429, '<!DOCTYPE html><title>Error - Request Blocked</title>')
  const blockedItem = await subs.addSubscription({ provider: 'deepseek', label: 'DeepSeek', apiKey: DEEPSEEK_KEY, platformToken: PLATFORM_TOKEN })
  eq(blockedItem.snapshot.platformExpired, false, '429 不标记登录态失效')
  eq(blockedItem.snapshot.platformError, 'platform_blocked', '429 记 platform_blocked')
  eq(blockedItem.snapshot.today, null, '429 不给今日消耗')

  // 余额接口本身失败：Key 无效 → 不该入库
  reset()
  route('https://api.deepseek.com/user/balance', 401, { error: 'bad key' })
  const before = subs.getSubscriptions().length
  let keyErr = ''
  try {
    await subs.addSubscription({ provider: 'deepseek', label: 'bad', apiKey: 'sk-bad' })
  } catch (e) {
    keyErr = e.code
  }
  eq(keyErr, 'unauthorized', '余额接口 401 → unauthorized')
  eq(subs.getSubscriptions().length, before, 'Key 无效不写入列表')

  // ==================== 6. fetchSubscriptionMonth ====================
  console.log('6. 翻月拉取')
  reset()
  route('https://api.deepseek.com/user/balance', 200, BALANCE)
  // 今日请求是单日区间：真实接口只回当天；月度请求回整月（含前一天）
  costRoute(
    {
      series: [
        { model: 'deepseek-flash', buckets: [{ time: '2026-12-05', cost: 0.5 }] },
        { model: 'deepseek-v4-pro', buckets: [{ time: '2026-12-05', cost: '0.25' }] },
      ],
    },
    (url) => {
    const start = Number(new URL(url).searchParams.get('start'))
    const end = Number(new URL(url).searchParams.get('end'))
    return end - start < 2 * 86400
  })
  costRoute(
    { series: [{ model: 'deepseek-flash', buckets: [{ time: '2026-12-04', cost: '0.12' }] }] },
    (url) => {
      const start = Number(new URL(url).searchParams.get('start'))
      const end = Number(new URL(url).searchParams.get('end'))
      return end - start >= 2 * 86400
    },
  )
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/amount', 200, envelope(amountBody))
  const withPlatform = await subs.addSubscription({
    provider: 'deepseek',
    label: 'DeepSeek',
    apiKey: DEEPSEEK_KEY,
    platformToken: PLATFORM_TOKEN,
  })
  eq(withPlatform.snapshot.billing, 'balance', 'billing=balance')
  eq(withPlatform.snapshot.today?.cost, 0.75, '今日消耗取当天合计')
  eq(withPlatform.snapshot.today?.tokens, 65, '今日 token 累计')
  eq(withPlatform.snapshot.month?.year, Number(withPlatform.snapshot.today.date.slice(0, 4)), '月度快照带年份')
  // peak 只在读列表时补上，不落库：原文快照里不该有它
  const rawSnapshot = subs._internal.readDoc().find((i) => i.id === withPlatform.id).snapshot
  eq(rawSnapshot.peak, undefined, 'peak 不写进持久化快照')
  ok(withPlatform.snapshot.peak && typeof withPlatform.snapshot.peak.isPeak === 'boolean', 'publicItem 补上实时 peak')

  reset()
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/cost', 200, envelope(oldFamily))
  const month = await subs.fetchSubscriptionMonth({ id: withPlatform.id, year: 2026, month: 12 })
  eq(month.cost, 0.5, '翻月返回该月合计')
  eq(month.days.length, 2, '翻月返回每日金额')

  // 没有平台登录态的条目：翻月要给出明确错误码
  reset()
  route('https://api.deepseek.com/user/balance', 200, BALANCE)
  const noPlatform = await subs.addSubscription({ provider: 'deepseek', label: 'key-only', apiKey: DEEPSEEK_KEY })
  eq(noPlatform.hasPlatformToken, false, '没填平台登录态时 hasPlatformToken=false')
  let monthErr = ''
  try {
    await subs.fetchSubscriptionMonth({ id: noPlatform.id, year: 2026, month: 11 })
  } catch (e) {
    monthErr = e.code
  }
  eq(monthErr, 'platform_token_missing', '没有平台登录态时翻月报 platform_token_missing')

  // ==================== 7. 托盘结构 ====================
  console.log('7. 托盘条目')
  const tray = subs.getSubscriptionsTray()
  const trayItem = tray.find((t) => t.id === withPlatform.id)
  eq(trayItem.billing, 'balance', '托盘标记余额型')
  eq(trayItem.state, 'ok', '有余额时 state=ok（不因没有 windows 退化成 nodata）')
  eq(trayItem.balance, { currency: 'CNY', amount: -0.06 }, '托盘返回余额数字')
  eq(trayItem.today, { currency: 'CNY', amount: 0.75 }, '托盘返回今日金额')
  ok(trayItem.peak && typeof trayItem.peak.isPeak === 'boolean', '托盘返回峰谷状态')
  eq(trayItem.windows, [], '余额型没有进度窗口')

  const missingTray = tray.find((t) => t.id === noPlatform.id)
  eq(missingTray.billing, 'balance', '只填 Key 的条目也是余额型')
  eq(missingTray.state, 'ok', '只填 Key 时 state 仍是 ok（余额可用）')
  eq(missingTray.today, null, '没有平台登录态时托盘不给今日金额')

  // 自动关联条目（Key 在通用配置里，本机没有副本）只补平台登录态：
  // 刷新时要能回通用配置取 Key，不能因为「本机没存 Key」就报 no_key
  reset()
  const PROVIDERS_DOC = 'ccconfig_common_providers'
  store.set(PROVIDERS_DOC, {
    _id: PROVIDERS_DOC,
    data: { providers: [{ name: 'deepseek官方', baseUrl: 'https://api.deepseek.com/anthropic', apiKey: DEEPSEEK_KEY }] },
  })
  route('https://api.deepseek.com/user/balance', 200, BALANCE)
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/cost', 200, envelope(newFamily))
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/amount', 200, envelope(amountBody))
  // 同一服务已有用户自己的条目时不会插自动条目：先清掉本次建的 DeepSeek 条目，
  // 并把删除时记下的 dismissed 一并清掉（那只针对「用户删掉自动条目」的场景）
  for (const existing of subs.getSubscriptions()) {
    if (existing.provider === 'deepseek') subs.deleteSubscription(existing.id)
  }
  subs._internal.writeDocState({ items: subs._internal.readDocState().items, dismissed: [] })
  const autoItem = subs.getSubscriptions().find((i) => i.credentialSource === 'common')
  ok(!!autoItem, '通用配置里的 DeepSeek 供应商自动关联出一条订阅')
  let autoErr = ''
  let autoUpdated = null
  try {
    autoUpdated = await subs.updateSubscription({ id: autoItem.id, platformToken: PLATFORM_TOKEN })
  } catch (e) {
    autoErr = e.code
  }
  eq(autoErr, '', '自动条目只补平台登录态不会因为本机没 Key 而失败')
  eq(autoUpdated?.hasPlatformToken, true, '自动条目补上平台登录态')
  eq(autoUpdated?.credentialSource, 'common', '补平台登录态不改变「来自通用配置」的来源')
  ok(!!autoUpdated?.snapshot?.today, '补完平台登录态后立刻拿到今日消耗')

  console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
  process.exit(failed === 0 ? 0 : 1)
})()
