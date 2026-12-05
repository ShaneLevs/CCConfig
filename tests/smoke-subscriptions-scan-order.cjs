// Cookie 扫描顺序单测：node tests/smoke-subscriptions-scan-order.cjs
//
// 背景：订阅条目上已有 cookieSource（浏览器名）与 cookieDirs。每次「添加 / 编辑 / 重新读取」
// 都从 Chrome 开始试是很浪费的：用户上次在 ego lite 里登录过，重新读取却要先把
// Chrome / Edge / Brave / Chromium / Vivaldi / Arc 挨个试一遍（每个没登录的浏览器都可能
// 等一次 5 秒钥匙串超时）。
//
// findCookies 现在接受 preferredBrowser：查完手选目录就先试它，命中即止。
// 本测试用注入的假读取器断言：
//   1. preferredBrowser 命中时不再走后续浏览器（scanned 里没有它们）；
//   2. preferredBrowser 未命中时仍能按既有顺序回落并命中；
//   3. 清单外的应用（自动发现出来的）也能当作 preferredBrowser 优先尝试。
const path = require('node:path')

process.env.CCCONFIG_LOCALE = process.env.CCCONFIG_LOCALE || 'zh-CN'

const { findCookies } = require('../public/preload/services/browser-cookies')

let passed = 0
let failed = 0
const ok = (cond, name, detail) => {
  if (cond) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failed++
    console.error(`  ✗ ${name}${detail ? `（${detail}）` : ''}`)
  }
}

const COOKIE = (browser) => ({
  browser,
  host: 'open-design.ai',
  name: '__Secure-better-auth.session_token',
  value: `value-from-${browser}`,
})

// 假读取器：只有 hitIn 里列出的浏览器「有 Cookie」，其余返回空数组（=没登录）
const readersWithHit = (hitIn, { discoveredRoots = [] } = {}) => {
  const tried = []
  const triedDirs = []
  return {
    tried,
    readers: {
      // 手选目录：这里用一个假目录名记录一下，断言它排在最前
      inspectDir: (dir) => {
        triedDirs.push(dir)
        return { ok: false, kind: 'unknown' }
      },
      exists: () => true,
      readChromium: (source) => {
        tried.push(source.name)
        return hitIn.includes(source.name) ? [COOKIE(source.name)] : []
      },
      readFirefox: () => {
        tried.push('Firefox')
        return hitIn.includes('Firefox') ? [COOKIE('Firefox')] : []
      },
      readSafari: () => {
        tried.push('Safari')
        return hitIn.includes('Safari') ? [COOKIE('Safari')] : []
      },
      discoverChromiumRoots: () => discoveredRoots,
      readFile: () => Buffer.alloc(0),
    },
  }
}

const WANTED = {
  hosts: ['amr-api.open-design.ai', 'open-design.ai'],
  names: ['__Secure-better-auth.session_token'],
}

// ==================== 1. preferredBrowser 命中 ====================
console.log('1. preferredBrowser 命中时不再走后续浏览器')
{
  const { tried, readers } = readersWithHit(['ego lite'])
  const res = findCookies({ ...WANTED, preferredBrowser: 'ego lite', readers })
  ok(res.cookies.length > 0, '读到了 Cookie')
  ok(res.cookies[0].browser === 'ego lite', '命中的是 preferredBrowser')
  ok(tried[0] === 'ego lite', 'ego lite 是第一个被尝试的浏览器', `actual=${tried.join(',')}`)
  ok(!tried.includes('Chrome'), '不再尝试 Chrome（命中即止）')
  ok(!tried.includes('Edge') && !tried.includes('Brave'), '不再尝试 Edge / Brave')
  ok(!tried.includes('Firefox') && !tried.includes('Safari'), '不再尝试 Firefox / Safari')
  ok(res.scanned.length === 1 && res.scanned[0] === 'ego lite', 'scanned 里只有 preferredBrowser')
}

// preferredBrowser 是 Chrome 时同样只试它
{
  const { tried, readers } = readersWithHit(['Chrome'])
  const res = findCookies({ ...WANTED, preferredBrowser: 'Chrome', readers })
  ok(res.cookies[0]?.browser === 'Chrome', 'preferredBrowser=Chrome 命中')
  ok(tried.length === 1, '只尝试了一个浏览器', `actual=${tried.join(',')}`)
}

// ==================== 2. preferredBrowser 未命中 → 按既有顺序回落 ====================
console.log('2. preferredBrowser 未命中时仍能回落并命中')
{
  const { tried, readers } = readersWithHit(['Quark'])
  const res = findCookies({ ...WANTED, preferredBrowser: 'ego lite', readers })
  ok(res.cookies[0]?.browser === 'Quark', '最终命中的是内置清单里的 Quark')
  // 既有顺序里 ego lite 在 Quark 之前：先试 preferred（ego lite），再按清单顺序继续，
  // 但 ego lite 不会被重复尝试
  ok(tried[0] === 'ego lite', '先试 preferredBrowser', `actual=${tried.join(',')}`)
  ok(tried.filter((n) => n === 'ego lite').length === 1, 'preferredBrowser 不会被重复尝试', `actual=${tried.join(',')}`)
  ok(tried.indexOf('Chrome') > 0, '未命中后继续按清单顺序试 Chrome', `actual=${tried.join(',')}`)
  ok(tried.indexOf('Quark') > tried.indexOf('Chrome'), 'Quark 在清单顺序中位于 Chrome 之后', `actual=${tried.join(',')}`)
}

// 没给 preferredBrowser 时行为与改造前一致：从清单第一个开始
{
  const { tried, readers } = readersWithHit(['Chrome'])
  findCookies({ ...WANTED, readers })
  ok(tried[0] === 'Chrome', '不给 preferredBrowser 时仍从清单第一个开始', `actual=${tried.join(',')}`)
}

// 全都未命中：既有「走完全部候选」的行为不变
{
  const { tried, readers } = readersWithHit([])
  const res = findCookies({ ...WANTED, preferredBrowser: 'Chrome', readers })
  ok(res.cookies.length === 0, '全都没命中时返回空')
  ok(tried.includes('Firefox'), '仍然尝试了 Firefox')
  ok(tried.includes('Safari') || process.platform !== 'darwin', 'macOS 上仍然尝试了 Safari')
}

// ==================== 3. 清单外的应用（自动发现）也能优先 ====================
console.log('3. 自动发现的应用可以作为 preferredBrowser')
{
  const { tried, readers } = readersWithHit(['Lark'])
  const res = findCookies({
    ...WANTED,
    preferredBrowser: 'Lark',
    readers: { ...readers, discoverChromiumRoots: () => ['/fake/Lark'] },
  })
  ok(res.cookies[0]?.browser === 'Lark', '命中的是自动发现出来的应用')
  ok(tried.includes('Lark'), '尝试了 Lark')
  ok(!tried.includes('Example Shell'), '没有盲目尝试发现结果里的其它应用')
  ok(tried.filter((n) => n === 'Lark').length === 1, 'Lark 只被尝试一次')
}

// ==================== 4. 与手选目录的顺序关系 ====================
console.log('4. 手选目录仍然排在最前')
{
  const dirs = ['/fake/browser-profile']
  const { readers } = readersWithHit(['ego lite'])
  const order = []
  const wrapped = {
    ...readers,
    inspectDir: (dir) => {
      order.push(`inspect:${path.basename(dir)}`)
      return { ok: false, kind: 'unknown' }
    },
    readChromium: (source) => {
      order.push(source.name)
      return source.name === 'ego lite' ? [COOKIE('ego lite')] : []
    },
  }
  const res = findCookies({ ...WANTED, preferredBrowser: 'ego lite', customDirs: dirs, readers: wrapped })
  ok(order[0] === 'inspect:browser-profile', '先看手选目录', `actual=${order.join(',')}`)
  ok(order[1] === 'ego lite', '再看 preferredBrowser', `actual=${order.join(',')}`)
  ok(res.cookies[0]?.browser === 'ego lite', '最终命中 preferredBrowser')
}

console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
process.exit(failed === 0 ? 0 : 1)
