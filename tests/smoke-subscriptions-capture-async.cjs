// captureCookie 异步化单测：node tests/smoke-subscriptions-capture-async.cjs
//
// 背景：captureCookie 以前是同步函数，桌面版 bridge 的同步 XHR 就在 WebView 主线程上
// 原地跑完 findCookies —— 未命中时要遍历已知清单 → 自动发现（实测 330ms 扫 1500+ 目录）
// → Firefox → Safari，弹窗刚出现用户去点「服务」下拉，整条主线程被占住。
//
// 本测试断言：
//   1. captureCookie 返回 thenable；
//   2. 在扫描未完成的 1500ms 内，一个 100ms 的定时器先触发（主线程没被占住）；
//   3. 结果 found 与假扫描的返回值一致；
//   4. 同一 provider 并发两次只跑一次扫描；
//   5. 超时分支返回 timeout（用注入的极短上限，不真的等 26 秒）。
const path = require('node:path')

process.env.CCCONFIG_LOCALE = process.env.CCCONFIG_LOCALE || 'zh-CN'

// ---- window.utools 内存桩 ----
const store = new Map()
global.window = {
  utools: {
    getNativeId: () => 'capture-async-native',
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
    showOpenDialog: () => null,
  },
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 假扫描：可控耗时 + 计数器，形状与 browser-cookies.findCookies 一致
let scanCalls = 0
let scanDelayMs = 0
let scanResult = null
const installScanner = (delayMs, result) => {
  scanCalls = 0
  scanDelayMs = delayMs
  scanResult = result
  parse.setCaptureScanner(async () => {
    scanCalls += 1
    await sleep(delayMs)
    return result
  })
  // 每次用例都从干净缓存开始，否则 30 秒探测缓存会把第二次调用直接短路
  parse.clearCaptureCache()
}

const HIT = {
  cookies: [{ browser: 'ego lite', host: 'open-design.ai', name: '__Secure-better-auth.session_token', value: 'abc%3D' }],
  appBound: false,
  supported: true,
  scanned: ['ego lite'],
  keychainBlocked: '',
}
const MISS = { cookies: [], appBound: false, supported: true, scanned: ['Chrome'], keychainBlocked: '' }

;(async () => {
  // ==================== 1. thenable + 不阻塞主线程 ====================
  console.log('1. 异步：返回 thenable，扫描期间主线程可继续跑')
  installScanner(1500, HIT)
  const order = []
  const pending = subs.captureCookie('open-design')
  ok(pending && typeof pending.then === 'function', 'captureCookie 返回 thenable')
  const timer = new Promise((r) =>
    setTimeout(() => {
      order.push('timer-100ms')
      r('timer')
    }, 100),
  )
  const outcome = await Promise.race([pending.then(() => 'scan'), timer])
  ok(outcome === 'timer', '100ms 定时器在 1500ms 扫描完成前触发（主线程没有被占住）')
  const res = await pending
  ok(res.found === true, '扫描完成后 found=true')
  ok(res.browser === 'ego lite', '结果里的浏览器与假扫描一致')
  ok(res.header === '__Secure-better-auth.session_token=abc%3D', 'Cookie 头由适配器组装')
  ok(scanCalls === 1, '只跑了一次扫描')

  // ==================== 2. 并发去重 ====================
  console.log('2. 并发：同一 provider 两次调用只扫一次')
  installScanner(300, HIT)
  const [a, b] = await Promise.all([
    subs.captureCookie('open-design'),
    subs.captureCookie('open-design'),
  ])
  ok(scanCalls === 1, `同一 provider 并发两次只扫一次（实际 ${scanCalls} 次）`)
  ok(a.found === true && b.found === true, '两次调用都拿到命中结果')
  ok(a.browser === b.browser, '两次结果一致')

  // 参数不同时不能错误复用：同一个 provider 换了 customDirs 要重新扫
  installScanner(50, HIT)
  await subs.captureCookie('open-design', { customDirs: [] })
  await subs.captureCookie('open-design', { customDirs: ['/tmp/other-profile'] })
  ok(scanCalls === 2, 'customDirs 不同 → 分别扫描（不错误复用）')

  // ==================== 3. 探测缓存 ====================
  console.log('3. 探测缓存：30 秒内成功结果直接复用')
  installScanner(50, HIT)
  await subs.captureCookie('open-design')
  await subs.captureCookie('open-design')
  ok(scanCalls === 1, '20 次连点只扫一次（成功结果进缓存）')

  // 失败不缓存：用户可能刚在浏览器里登录完，重试必须真的重扫
  installScanner(10, MISS)
  const miss1 = await subs.captureCookie('open-design')
  const miss2 = await subs.captureCookie('open-design')
  ok(miss1.found === false && miss2.found === false, '未命中时 found=false')
  ok(scanCalls === 2, '失败结果不进缓存（第二次真的重扫）')

  // ==================== 4. 超时分支 ====================
  console.log('4. 超时：扫描超过上限返回 timeout')
  // 把上限压到 80ms 再让假扫描拖到 400ms，等价于真实场景的 26 秒 > 25 秒
  const realTimeout = process.env.CCCONFIG_COOKIE_CAPTURE_TIMEOUT_MS
  process.env.CCCONFIG_COOKIE_CAPTURE_TIMEOUT_MS = '80'
  try {
    installScanner(400, HIT)
    const started = Date.now()
    const timedOut = await subs.captureCookie('open-design')
    const cost = Date.now() - started
    ok(timedOut.found === false, '超时后 found=false')
    ok(timedOut.error === 'timeout', `超时错误码是 timeout（got=${timedOut.error}）`)
    ok(cost < 400, `超时不等到假扫描结束就返回（${cost}ms < 400ms）`)
  } finally {
    if (realTimeout === undefined) delete process.env.CCCONFIG_COOKIE_CAPTURE_TIMEOUT_MS
    else process.env.CCCONFIG_COOKIE_CAPTURE_TIMEOUT_MS = realTimeout
  }

  // ==================== 5. 退化输入 ====================
  console.log('5. 退化输入')
  installScanner(10, HIT)
  const apiKeyProvider = await subs.captureCookie('opencode-go')
  ok(apiKeyProvider.found === false && apiKeyProvider.error === 'api_key_provider', 'API Key 型不扫浏览器')
  const unknown = await subs.captureCookie('nope')
  ok(unknown.found === false && unknown.error === 'unknown_provider', '未知 provider 直接返回')
  ok(scanCalls === 0, '上述两种情况都没有启动扫描')

  // 扫描进程报错：不能冒成未捕获异常，要有一个可展示的失败结果
  installScanner(10, HIT)
  parse.setCaptureScanner(async () => ({ error: 'worker_exit_1' }))
  parse.clearCaptureCache()
  const broken = await subs.captureCookie('open-design')
  ok(broken.found === false && broken.error === 'scan_failed', '扫描进程异常 → scan_failed')

  console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
  process.exit(failed === 0 ? 0 : 1)
})()
