// 桌面版错误码透传的静态回归测试：node tests/smoke-subscription-error-channel.cjs
//
// 背景：订阅服务的错误码是 `err.code`（unauthorized / no_plan / invalid_platform_token /
// timeout …），渲染层用 `t('commonApp.subscription.error.' + e.code)` 选文案。
// 桌面版走 window.services 的 RPC：sidecar 只回 `svcCode` 时，WebView 侧 `e.code`
// 永远是 undefined，所有订阅错误都退化成「接口返回异常」——新增的
// invalid_platform_token / timeout 提示用户根本看不到。
//
// 服务层的两套历史命名（`code` 与 `svcCode`）必须都透传：`svcCode` 是通用供应商
// PROVIDER_EXISTS 用的，不能改名，只能并存。
//
// 这类错误只在桌面版出现、编译不报、单测不联网也跑不出来，只能静态检查链路。
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const SIDECAR = fs.readFileSync(path.join(ROOT, 'desktop/sidecar/server.js'), 'utf-8')
const SHIM = fs.readFileSync(path.join(ROOT, 'desktop/bridge/window-shim.js'), 'utf-8')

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

console.log('1. sidecar：异步任务通道两个错误码都回传')
ok(/code:\s*"",/.test(SIDECAR), '任务对象带 code 字段')
ok(/task\.code = String\(\(payload && payload\.code\) \|\| ""\)/.test(SIDECAR), 'settle 时写入 task.code')
ok(/code:\s*task\.code \|\| undefined/.test(SIDECAR), '/rpc-poll 回包带 code')
ok(/svcCode:\s*task\.svcCode \|\| undefined/.test(SIDECAR), '/rpc-poll 仍回包 svcCode（向后兼容）')

console.log('2. sidecar：同步 RPC 错误也带 code')
ok(
  /code:\s*\(e && e\.code\) \|\| undefined/.test(SIDECAR),
  '/rpc 失败回包带 code',
)
ok(
  /svcCode:\s*\(e && e\.svcCode\) \|\| undefined/.test(SIDECAR),
  '/rpc 失败回包仍带 svcCode',
)

console.log('3. bridge：错误对象挂上 code')
ok(/err\.code = payload\.code \|\| ""/.test(SHIM), '同步调用失败时挂 code')
// 异步轮询分支：把 poll 里的错误处理单独截出来断言，避免匹配到同步分支那一处
const pollSection = SHIM.slice(SHIM.indexOf('function pollAsyncTask'))
ok(
  /payload\.status === "error"[\s\S]{0,400}?err\.code = payload\.code \|\| ""/.test(pollSection),
  '异步任务结果失败时挂 code',
)
ok(/err\.svcCode = payload\.svcCode \|\| ""/.test(SHIM), '两条分支都保留 svcCode')

console.log('4. 渲染层按 code 选文案（依赖上面的透传）')
const VIEW = fs.readFileSync(path.join(ROOT, 'src/Switch/common/SubscriptionsView.vue'), 'utf-8')
ok(/error\.\$\{e\.code \|\| "http"\}/.test(VIEW), '订阅页按 e.code 取 i18n 文案')

console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
process.exit(failed === 0 ? 0 : 1)
