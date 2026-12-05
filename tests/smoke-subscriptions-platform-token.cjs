// 平台登录态归一化单测：node tests/smoke-subscriptions-platform-token.cjs
//
// 背景：用户在 platform.deepseek.com 的 Application → Local Storage 里复制到的是
//   {"value":"brYkow…","__version":"0"}
// 而不是裸 token。旧实现把整串加密存成 platformToken，刷新时拼成
// `Authorization: Bearer {整段 JSON}`，平台必然回 40003 Authorization Failed ——
// 用户侧看到的就是「只有填 value 才有效」。
//
// 本测试覆盖：
//   1. 六种合法输入形状（含双层编码、userToken= 前缀、带引号、直接传对象）落盘后解密
//      都等于同一个干净 token；
//   2. 五种非法输入（空串/空白、{}、{"value":""}、{"value":123}、截断 JSON）抛
//      invalid_platform_token，且全部走 addSubscription / updateSubscription 同一个入口；
//   3. 历史脏数据（库里已经是整段 JSON）经 platformTokenOf 归一化后能正常用于请求。
const path = require('node:path')
const https = require('node:https')

process.env.CCCONFIG_LOCALE = process.env.CCCONFIG_LOCALE || 'zh-CN'

// ---- window.utools 内存桩 ----
const store = new Map()
global.window = {
  utools: {
    getNativeId: () => 'platform-token-native',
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

// ---- 假 https：只拦余额接口与平台接口，记录实际发出的 Authorization ----
const routes = []
const seenAuth = []
https.get = (target, options, callback) => {
  const url = typeof target === 'string' ? target : target.href || String(target)
  const match = routes.find((r) => (typeof r.match === 'function' ? r.match(url) : url.startsWith(r.match)))
  const auth = (options && options.headers && (options.headers.authorization || options.headers.Authorization)) || ''
  if (auth) seenAuth.push({ url, auth })
  const req = {
    on: (event, handler) => {
      if (event === 'error') req._onError = handler
      return req
    },
    destroy: () => {},
  }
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
const eq = (a, b, name) =>
  ok(JSON.stringify(a) === JSON.stringify(b), `${name}（got=${JSON.stringify(a)} want=${JSON.stringify(b)}）`)

const route = (match, status, body) =>
  routes.unshift({ match, status, body: typeof body === 'string' ? body : JSON.stringify(body) })
const reset = () => {
  routes.splice(0, routes.length)
  seenAuth.splice(0, seenAuth.length)
}
const envelope = (bizData) => ({ code: 0, data: { biz_code: 0, biz_data: bizData } })

const BALANCE = {
  is_available: true,
  balance_infos: [{ currency: 'CNY', total_balance: '12.34', granted_balance: '0.00', topped_up_balance: '12.34' }],
}
const COST = { series: [{ model: 'deepseek-flash', buckets: [{ time: '2026-12-05', cost: '0.5' }] }] }
const AMOUNT = { series: [{ model: 'deepseek-flash', buckets: [{ time: '2026-12-05', usage: { PROMPT_CACHE_HIT_TOKEN: 10, RESPONSE_TOKEN: 5 } }] }] }

const DEEPSEEK_KEY = 'sk-test-deepseek'
const TOKEN = 'brYkowyPPtestVALUEonly1234567890'

// 每条用例都从空库开始，避免上一条的 settings 影响
const clearItems = () => {
  const doc = parse.readDoc()
  for (const item of doc) parse.writeDoc(parse.readDoc().filter((i) => i.id !== item.id))
  reset()
  route('https://api.deepseek.com/user/balance', 200, BALANCE)
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/cost', 200, envelope(COST))
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/amount', 200, envelope(AMOUNT))
}

// ==================== 1. 六种合法输入 ====================
console.log('1. 合法输入：落盘后永远是同一个干净 token')
const LEGAL = [
  ['纯 token', TOKEN],
  ['JSON 对象序列化', JSON.stringify({ value: TOKEN, __version: '0' })],
  ['双层编码（外层还是字符串）', JSON.stringify(JSON.stringify({ value: TOKEN, __version: '0' }))],
  ['userToken= 前缀', `userToken=${TOKEN}`],
  ['整段带首尾引号', `"${TOKEN}"`],
  ['直接传对象', { value: TOKEN, __version: '0' }],
  ['带换行的整段', `{\n  "value": "${TOKEN}",\n  "__version": "0"\n}`],
]

;(async () => {
  for (const [label, input] of LEGAL) {
    clearItems()
    const item = await subs.addSubscription({
      provider: 'deepseek',
      label: 'DeepSeek',
      apiKey: DEEPSEEK_KEY,
      platformToken: input,
    })
    const raw = parse.readDoc().find((i) => i.id === item.id)
    eq(parse.platformTokenOf(raw), TOKEN, `${label}：解密后是干净 token`)
    // 请求里用的也是干净 token，不是整段 JSON
    const platformCalls = seenAuth.filter((c) => c.url.includes('platform.deepseek.com'))
    eq(platformCalls.length > 0, true, `${label}：确实调用了平台接口`)
    eq(platformCalls[0].auth, `Bearer ${TOKEN}`, `${label}：Authorization 是 Bearer + 干净 token`)
  }

  // ==================== 2. 五种非法输入 ====================
  console.log('2. 非法输入：抛 invalid_platform_token')
  const ILLEGAL = [
    ['空串', ''],
    ['纯空白', '   \n\t  '],
    ['空对象', '{}'],
    ['value 为空', '{"value":""}'],
    ['value 不是字符串', '{"value":123}'],
    ['截断 JSON', '{"value":"abc'],
  ]
  for (const [label, input] of ILLEGAL) {
    clearItems()
    let addCode = ''
    try {
      await subs.addSubscription({ provider: 'deepseek', label: 'x', apiKey: DEEPSEEK_KEY, platformToken: input })
    } catch (e) {
      addCode = e.code || ''
    }
    eq(addCode, 'invalid_platform_token', `addSubscription：${label}`)
    eq(parse.readDoc().length, 0, `addSubscription：${label} 不写入错误条目`)

    // 同一入口也覆盖 updateSubscription：整段 JSON 换到已有条目上同样要报错
    clearItems()
    const existing = await subs.addSubscription({ provider: 'deepseek', label: 'DeepSeek', apiKey: DEEPSEEK_KEY })
    let updateCode = ''
    try {
      await subs.updateSubscription({ id: existing.id, platformToken: input })
    } catch (e) {
      updateCode = e.code || ''
    }
    eq(updateCode, 'invalid_platform_token', `updateSubscription：${label}`)
    const after = parse.readDoc().find((i) => i.id === existing.id)
    eq(parse.platformTokenOf(after), '', `updateSubscription：${label} 不会把坏值存成登录态`)
  }

  // 「留空 = 沿用」的语义不能被归一化破坏
  clearItems()
  const keep = await subs.addSubscription({
    provider: 'deepseek',
    label: 'DeepSeek',
    apiKey: DEEPSEEK_KEY,
    platformToken: `{"value":"${TOKEN}"}`,
  })
  await subs.updateSubscription({ id: keep.id, platformToken: undefined })
  eq(
    parse.platformTokenOf(parse.readDoc().find((i) => i.id === keep.id)),
    TOKEN,
    'updateSubscription 不传 platformToken 时沿用已存值',
  )
  // 只改名字也不会把平台登录态弄丢
  await subs.updateSubscription({ id: keep.id, label: 'renamed' })
  eq(
    parse.platformTokenOf(parse.readDoc().find((i) => i.id === keep.id)),
    TOKEN,
    '只改备注名时平台登录态保留',
  )

  // ==================== 3. 历史脏数据迁移 ====================
  console.log('3. 历史脏数据：库里是整段 JSON 也要能用')
  clearItems()
  const dirty = {
    id: 'legacy_dirty',
    provider: 'deepseek',
    label: 'DeepSeek',
    credential: require('../public/preload/services/crypto').encrypt(DEEPSEEK_KEY),
    credentialSource: 'manual',
    // 旧版本就是这么存的：整段 JSON 加密进 platformToken
    platformToken: require('../public/preload/services/crypto').encrypt(
      JSON.stringify({ value: TOKEN, __version: '0' }),
    ),
    snapshot: null,
    lastError: '',
    lastErrorAt: 0,
    cookieExpired: false,
    updatedAt: 0,
  }
  parse.writeDoc([dirty])
  eq(parse.platformTokenOf(parse.readDoc()[0]), TOKEN, 'platformTokenOf 对历史脏数据归一化（幂等）')
  // 再调一次还是同一个结果
  eq(parse.platformTokenOf(parse.readDoc()[0]), TOKEN, 'platformTokenOf 二次调用仍然幂等')

  const refreshed = await subs.refreshSubscription('legacy_dirty')
  const platformCalls = seenAuth.filter((c) => c.url.includes('platform.deepseek.com'))
  eq(platformCalls.length > 0, true, '历史脏数据刷新时确实请求了平台接口')
  eq(platformCalls[0].auth, `Bearer ${TOKEN}`, '历史脏数据刷新时用的是干净 token，不会 40003')
  eq(refreshed.hasPlatformToken, true, '对外结构仍标记已存平台登录态')
  eq(refreshed.snapshot?.today?.cost, 0.5, '历史脏数据也能拿到今日消耗')

  // 完全认不出的历史值（比如手动改坏了）不能让整条订阅崩：按「未填写」处理
  parse.writeDoc([
    { ...dirty, platformToken: require('../public/preload/services/crypto').encrypt('{"broken":') },
  ])
  eq(parse.platformTokenOf(parse.readDoc()[0]), '', '认不出的历史值按未填写处理，不抛错')

  // ==================== 4. fetchSubscriptionMonth 不需要二次处理 ====================
  console.log('4. fetchSubscriptionMonth 直接用已归一化的 token')
  clearItems()
  const monthItem = await subs.addSubscription({
    provider: 'deepseek',
    label: 'DeepSeek',
    apiKey: DEEPSEEK_KEY,
    platformToken: `userToken=${TOKEN}`,
  })
  reset()
  route('https://platform.deepseek.com/api/v0/usage/by_api_key/cost', 200, envelope(COST))
  const month = await subs.fetchSubscriptionMonth({ id: monthItem.id, year: 2026, month: 12 })
  eq(month.cost, 0.5, '翻月拿到合计')
  eq(seenAuth[0]?.auth, `Bearer ${TOKEN}`, '翻月请求用的是干净 token')

  // ==================== 5. 纯函数边界 ====================
  console.log('5. 归一化纯函数的边界')
  eq(parse.normalizePlatformToken(TOKEN), TOKEN, '纯函数：纯 token 原样返回')
  eq(parse.normalizePlatformToken({ value: TOKEN }), TOKEN, '纯函数：对象取 .value')
  let deepErr = ''
  try {
    // 超过 4 层的嵌套直接拒绝，避免病态输入把递归拖死
    let nested = TOKEN
    for (let i = 0; i < 8; i++) nested = JSON.stringify(nested)
    parse.normalizePlatformToken(nested)
  } catch (e) {
    deepErr = e.code
  }
  eq(deepErr, 'invalid_platform_token', '纯函数：病态嵌套不会无限递归')

  console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
  process.exit(failed === 0 ? 0 : 1)
})()
