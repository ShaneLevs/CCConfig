// 订阅弹窗「未命中原因」文案键的守卫测试：node tests/smoke-subscriptions-reason-hints.cjs
//
// 背景（main 上就有的缺陷）：
//   SubscriptionsView.vue 按 `${captureReason}Hint` 拼 i18n 键，captureReason 的取值是
//   scanFailed / keychain / appBound / unsupported。但中英两份 commonApp.json 里只有
//   `keychainPrompt`，没有 `keychainHint` —— 用户没点钥匙串授权框时，界面上渲染出来的
//   是字面量 `commonApp.subscription.keychainHint`。这类拼键错误编译不报、运行不抛异常，
//   只会静默把 key 露给用户，只能靠静态检查兜住。
//
// 断言：
//   1. 模板里确实用 `${captureReason}Hint` 拼键（防止有人改回写死的单一路径，让本测试形同虚设）；
//   2. 从源码里抽出的每个 captureReason 取值，在中英两份 commonApp.json 里都有
//      对应的 `<取值>Hint` 键，且值非空；
//   3. 顺带保证它是唯一的取文本路径：模板里不应再出现别的 `<literal>Hint` 直接拼法。
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const VIEW = fs.readFileSync(path.join(ROOT, 'src/Switch/common/SubscriptionsView.vue'), 'utf-8')
const LOCALES = ['zh-CN', 'en-US']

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

const readJson = (locale) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/i18n', locale, 'commonApp.json'), 'utf-8'))

// 从源码里每一条 `captureReason.value = …` 赋值表达式抽出取值，取并集。
// 源码里有多处赋值：打开弹窗 / 换服务时重置成空串（不是取值，排除），
// 以及未命中时那条三元链（scanFailed / keychain / appBound / unsupported / ""）。
// 只取三元分支的**结果**（紧跟 `?` 的那个字面量）：表达式里还有
// `res.error === "timeout"` 这类比较用的字面量，那些是错误码而不是取值。
const extractReasonValues = (source) => {
  const marker = 'captureReason.value ='
  const values = new Set()
  let from = 0
  for (;;) {
    const start = source.indexOf(marker, from)
    if (start < 0) break
    // 从赋值号开始，按括号深度找到表达式结束（遇到深度 0 的分号）
    let depth = 0
    let end = source.length
    for (let i = start + marker.length; i < source.length; i++) {
      const ch = source[i]
      if (ch === '(' || ch === '[') depth += 1
      else if (ch === ')' || ch === ']') depth -= 1
      else if (ch === ';' && depth === 0) {
        end = i
        break
      }
    }
    const expr = source.slice(start + marker.length, end)
    for (const m of expr.matchAll(/\?\s*"([A-Za-z][A-Za-z0-9]*)"/g)) values.add(m[1])
    from = end + 1
  }
  return [...values]
}

console.log('1. 模板按 captureReason 拼键')
ok(
  /t\(`commonApp\.subscription\.\$\{captureReason\}Hint`\)/.test(VIEW),
  '模板用 ${captureReason}Hint 拼 i18n 键',
)

console.log('2. 每个 captureReason 取值都有对应 Hint 文案')
const reasons = extractReasonValues(VIEW)
ok(reasons.length > 0, '从源码抽到了 captureReason 的取值', `got=${JSON.stringify(reasons)}`)
// 这条是给「抽取值」逻辑本身的护栏：四档语义写在代码注释里，抽不到就说明正则或写法变了
ok(
  ['scanFailed', 'keychain', 'appBound', 'unsupported'].every((r) => reasons.includes(r)),
  '四档取值都能抽到（scanFailed / keychain / appBound / unsupported）',
  `got=${JSON.stringify(reasons)}`,
)

for (const locale of LOCALES) {
  const messages = readJson(locale)
  const subscription = (messages.commonApp && messages.commonApp.subscription) || {}
  for (const reason of reasons) {
    const key = `${reason}Hint`
    const value = subscription[key]
    ok(
      typeof value === 'string' && value.trim() !== '',
      `${locale}: commonApp.subscription.${key} 存在且非空`,
      typeof value === 'undefined' ? '键不存在' : `值=${JSON.stringify(value).slice(0, 60)}`,
    )
  }
}

console.log('3. 没有残留的旧键名 / 写死路径')
for (const locale of LOCALES) {
  const subscription = readJson(locale).commonApp.subscription
  ok(
    !Object.prototype.hasOwnProperty.call(subscription, 'keychainPrompt'),
    `${locale}: keychainPrompt 已改名，不再留作别名`,
  )
}
ok(
  !/t\('commonApp\.subscription\.(keychain|appBound|unsupported|scanFailed)Hint'\)/.test(VIEW),
  '模板没有写死某一条 Hint 键',
)

console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
process.exit(failed === 0 ? 0 : 1)
