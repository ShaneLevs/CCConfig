// 订阅编辑弹窗的模板结构回归测试：node tests/smoke-subscriptions-dialog.cjs（仓库根目录运行）
//
// 背景（v2.0.x DeepSeek 卡片引入时踩过）：
//   DeepSeek 的「平台登录态」块原先用 `v-if="isApiKeyProvider && hasPlatformTokenField"` 插在
//   API Key 块（`v-if="isApiKeyProvider"`）与它的 `v-else`（浏览器 Cookie 登录态）之间。
//   Vue 把 `v-else` 配到了新块上，于是编辑 OpenCode Go / Command Code 时同时冒出
//   「API Key」和整块「登录态 / 读取登录态 / 浏览器目录 / 手动填 Cookie」——
//   既误导用户，也让 API Key 型条目多出无意义的 Cookie 操作。
//
// 这类错误编译不报、单测不联网也跑不出来，只能靠静态检查模板的分支链。
// 本测试不加载 Vue，只读源码：
//   1. `v-if="isApiKeyProvider"` 的 API Key 块，它的 `v-else` 必须紧跟在一个
//      `v-if="!isApiKeyProvider"` 的登录态块上（当前写法），或直接相邻（旧写法）；
//   2. 平台登录态块不得出现在 API Key 块与登录态块之间；
//   3. 登录态块必须只在 `!isApiKeyProvider` 时渲染。
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const SOURCE = fs.readFileSync(path.join(ROOT, 'src/Switch/common/SubscriptionsView.vue'), 'utf-8')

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

console.log('1. 编辑弹窗的凭证分支')

const apiKeyIndex = SOURCE.indexOf('<div v-if="isApiKeyProvider" class="subs-form-item">')
const platformIndex = SOURCE.indexOf('v-if="isApiKeyProvider && hasPlatformTokenField"')
const cookieIndex = SOURCE.indexOf('commonApp.subscription.loginState')

ok(apiKeyIndex > 0, '找得到 API Key 块')
ok(cookieIndex > 0, '找得到浏览器登录态块')
ok(platformIndex > apiKeyIndex, '平台登录态块在 API Key 块之后', `apiKey=${apiKeyIndex} platform=${platformIndex}`)

// 登录态块的开标签行必须是 `v-if="!isApiKeyProvider"`，不能是裸 `v-else`
const loginLabelAt = SOURCE.indexOf('<label class="subs-form-label">{{ t(\'commonApp.subscription.loginState\') }}</label>')
const blockStart = SOURCE.lastIndexOf('<div', loginLabelAt)
const blockOpenTag = SOURCE.slice(blockStart, loginLabelAt)
ok(
  blockOpenTag.includes('v-if="!isApiKeyProvider"'),
  '登录态块以 v-if="!isApiKeyProvider" 开头',
  blockOpenTag.replace(/\s+/g, ' ').slice(0, 120),
)
ok(!/v-else/.test(blockOpenTag), '登录态块不再用 v-else 承接 API Key 块', blockOpenTag.replace(/\s+/g, ' ').slice(0, 120))

// 平台登录态块必须带 hasPlatformTokenField，否则非 DeepSeek 的 API Key 型也会多一个输入框
ok(
  SOURCE.includes('v-if="isApiKeyProvider && hasPlatformTokenField"'),
  '平台登录态块只在适配器声明 optionalPlatformToken 时出现',
)

console.log('2. 卡片分支')
// 余额型与配额型互斥：余额型用 v-if，配额型必须 v-else-if，否则余额型卡片会同时画出空的进度条区
const balanceIdx = SOURCE.indexOf('<template v-if="isBalanceItem(item)">')
const windowsIdx = SOURCE.indexOf('<div v-else-if="item.snapshot?.windows?.length" class="subs-windows">')
ok(balanceIdx > 0 && windowsIdx > balanceIdx, '配额型用 v-else-if 承接余额型', `balance=${balanceIdx} windows=${windowsIdx}`)

console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
process.exit(failed === 0 ? 0 : 1)
