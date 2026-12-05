// 网关「持续接管」冒烟测试：node tests/smoke-autoroute-takeover-test.cjs
// 验证：
//   1. 首次下发后 15 个 app 都有 state:'ok' 记录，getAutoRouteTakeover() 返回同一清单
//   2. 改网关映射 / 勾选后调包装后的 writeAutoRouteConfig → 托管 agent 的模型清单自动变化（不再显式下发）
//   3. 已取消接管的 app 在网关改动后不变
//   4. 手动改 router（改 baseUrl / 删条目）→ 带 app 读取返回 released 且记录被删除，之后网关改动不再写它
//   5. 刚下发完立刻校验不误判（含 Claude 加密 key 的非确定性）
//   6. 再次手动下发能把 app 重新置为 state:'ok'
//   7. 换默认模型 / 停用供应商不解除托管（pi defaultModel、minimax enabled）
//   8. 写文件失败 → 记录变 state:'error'，且读取时不会被当成手动编辑删除
// 放 tests/ 而非 public/：public 下文件会被 Vite 原样复制进 dist 随插件打包。
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ccconfig-takeover-'))
process.env.HOME = tmp
process.env.USERPROFILE = tmp
process.env.CCCONFIG_LOCALE = 'zh-CN'
// 装载 preload 入口会用共享本地库（~/.ccconfig/db）：把它指到临时目录，避免碰真实数据
process.env.CCCONFIG_DATA_DIR = path.join(tmp, '.ccconfig')
// 统计/技能等无关域不参与本次测试，清掉外部覆盖变量避免读到真实目录
for (const key of ['CLINE_DIR', 'CLINE_DATA_DIR', 'DSH_HOME', 'KIMI_HOME', 'MINIMAX_HOME', 'CODEX_HOME', 'ZCODE_HOME', 'GROK_HOME', 'HERMES_HOME', 'PI_HOME', 'OMP_HOME']) {
  delete process.env[key]
}

// 最小 uTools stub：宿主 DB（装载期会被导入共享库）+ 家目录 + 插件生命周期
const dbDocs = new Map()
global.window = global.window || {}
window.utools = {
  getPath: () => tmp,
  getNativeId: () => 'test-native',
  shellOpenPath: () => {},
  shellOpenExternal: () => {},
  copyText: () => {},
  showOpenDialog: () => null,
  setFeature: () => {},
  removeFeature: () => {},
  getFeatures: () => [],
  onPluginEnter: () => {},
  onPluginOut: () => {},
  db: {
    get: (id) => dbDocs.get(id) || null,
    put: (doc) => {
      if (!doc || !doc._id) return { ok: false, message: 'id required' }
      const prev = dbDocs.get(doc._id)
      if (prev && doc._rev && prev._rev !== doc._rev) return { ok: false, message: 'conflict' }
      dbDocs.set(doc._id, { ...doc, _rev: (prev && prev._rev) || '1' })
      return { ok: true, id: doc._id, rev: '1' }
    },
    remove: (id) => { dbDocs.delete(id); return { ok: true } },
    allDocs: () => Array.from(dbDocs.values()),
  },
}

const crypto = require('../public/preload/services/crypto')
const pi = require('../public/preload/services/pi')
const opencode = require('../public/preload/services/opencode')
const minimax = require('../public/preload/services/minimax')
const dispatch = require('../public/preload/services/dispatch')
const autoroute = require('../public/preload/services/autoroute')

// window.services 是包装后的写入口：这里只装载 preload 入口，拿到真实的
// writeAutoRouteConfig（含托管自动同步）与托管读取接口，和渲染层调用同一套
require('../public/preload/services.js')
const SVC = window.services
// services.js 装载后读写走共享本地库，这里的读写都指向同一份文档。
// 文档 ID 里的 nativeId 是共享库自己算的设备 ID（跨 win/mac 一致的哈希），不是 uTools 宿主 ID
const localDb = require('../public/preload/services/local-db')
const hostDb = localDb.db

let passed = 0
let failed = 0
const ok = (cond, name) => {
  if (cond) { passed++; console.log(`  ✓ ${name}`) }
  else { failed++; console.error(`  ✗ ${name}`) }
}
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), `${name}（got=${JSON.stringify(a)} want=${JSON.stringify(b)}）`)

// 写配置后立即执行排队中的托管同步：写配置本身 250ms 内只排队一次，重建由 flush 触发
const flush = () => SVC.flushAutoRouteSync()
const writeConfig = (patch) => {
  const saved = SVC.writeAutoRouteConfig(patch)
  flush()
  return saved
}

const ALL_APPS = ['claude', 'opencode', 'pi', 'omp', 'reasonix', 'codex', 'kimi', 'minimax', 'qoder', 'zcode', 'hermes', 'dsh', 'grok', 'cline', 'commandcode']

// ==================== 网关配置与主数据 ====================
const CONFIG_DOC_ID = `ccconfig_autoroute_config_${localDb.getNativeId()}_utools`

const makeProvider = (models, extra = {}) => ({
  name: 'gw-upstream',
  api: 'openai-completions',
  baseUrl: 'https://upstream.example.com/v1',
  apiKey: crypto.encrypt('sk-upstream'),
  headers: {},
  models: models.map((id) => ({ id, name: id, contextWindow: 200000, maxTokens: 8192, reasoning: false, input: ['text'] })),
  ...extra,
})

const writeCommonProviders = (providers) => {
  putDoc({ _id: 'ccconfig_common_providers', data: { providers } })
}

// 共享库与 uTools DB 一样校验 _rev：覆盖写前先取当前版本（putForce 会绕过冲突校验）
const putDoc = (doc) => {
  const prev = hostDb.get(doc._id)
  const payload = { ...doc }
  if (prev && prev._rev) payload._rev = prev._rev
  else delete payload._rev
  return localDb.putForce(payload)
}

const gatewayConfig = () => hostDb.get(CONFIG_DOC_ID).data

const setGatewayModels = (modelIds, patch = {}) => {
  writeCommonProviders([makeProvider(modelIds)])
  putDoc({
    _id: CONFIG_DOC_ID,
    data: {
      enabled: true,
      port: 17877,
      key: 'sk-ccr-testkey',
      mode: 'direct',
      selection: modelIds.map((id) => ({ provider: 'gw-upstream', modelId: id })),
      mappings: [],
      mappingSeeded: true,
      ...patch,
    },
  })
}

// ==================== 0. 首次下发：15 个 app 全部进入 ok ====================
console.log('0. 首次下发后全部进入托管')
for (const dir of ['.pi/agent', '.omp/agent', '.reasonix', '.kimi-code', '.minimax', '.qoder', '.zcode/v2', '.hermes', '.dsh/profiles/desktop', '.grok', '.cline/data/settings', '.commandcode', '.codex', '.claude', '.config/opencode']) {
  fs.mkdirSync(path.join(tmp, dir), { recursive: true })
}
setGatewayModels(['m-a', 'm-b'])
const freshResults = SVC.dispatchAutoRoute(ALL_APPS.map((app) => ({ app })))
const freshFailed = freshResults.filter((r) => !r.ok)
ok(freshFailed.length === 0, `全部 agent 首次下发无报错${freshFailed.length ? `（失败：${JSON.stringify(freshFailed)}）` : ''}`)

const firstTakeover = SVC.getAutoRouteTakeover()
eq(Object.keys(firstTakeover.apps).sort(), [...ALL_APPS].sort(), '15 个 app 都有托管记录')
ok(Object.values(firstTakeover.apps).every((r) => r.state === 'ok'), '记录全部为 state:ok')
ok(Object.values(firstTakeover.apps).every((r) => r.models === 2), '记录里的模型数 = 本次下发数')
ok(firstTakeover.enabled === true, 'enabled 表示有托管记录')
eq(gatewayConfig().takeover.pi.state, 'ok', '记录落在网关配置文档的 takeover 字段')
ok(/^[0-9a-f]{64}$/.test(gatewayConfig().takeover.pi.fingerprint), '指纹是 sha256 hex')

// ==================== 1. 指纹稳定性：刚下发完立刻校验不误判 ====================
console.log('1. 刚下发完立刻校验（含 Claude 加密 key）')
const immediate = SVC.getAutoRouteTakeover('claude')
ok(immediate.app.managed === true && immediate.app.released === false, 'claude 刚下发完不被判为手动编辑（加密 key 非确定性已被消掉）')
ok(immediate.app.state === 'ok', 'claude 托管状态为 ok')
for (const app of ALL_APPS) {
  const res = SVC.getAutoRouteTakeover(app)
  ok(res.app.managed && !res.app.released, `${app} 刚下发完校验不误判`)
}
// 再来一次：校验本身不应改动记录
ok(!!gatewayConfig().takeover.claude, '校验通过后记录仍在')

// ==================== 2. 网关改勾选 → 自动同步 ====================
console.log('2. 网关改模型勾选后自动同步')
const beforeSelectionAt = gatewayConfig().takeover.pi.at
// 主数据先落库：网关只下发「当前通用库里真实存在」的模型
writeCommonProviders([makeProvider(['m-a', 'm-b', 'm-c', 'm-d'])])
writeConfig({ selection: ['m-b', 'm-c', 'm-d'].map((id) => ({ provider: 'gw-upstream', modelId: id })) })
eq(pi.readPiModels().providers.router.models.map((m) => m.id), ['m-b', 'm-c', 'm-d'], 'pi：router 模型随网关勾选自动变化')
ok(gatewayConfig().takeover.pi.at > beforeSelectionAt, 'pi：托管记录时间戳被刷新')
ok(SVC.getAutoRouteTakeover('pi').app.state === 'ok', 'pi：自动同步后仍是 ok')
eq(Object.keys(opencode.readOpencodeConfig().provider.router.models), ['m-b', 'm-c', 'm-d'], 'opencode：同样被自动同步')

// 映射模式：改映射行也自动同步，且顺序 = 映射行顺序
console.log('2b. 改成映射模式 + 重排映射行')
writeConfig({
  mode: 'mapping',
  mappings: [
    { alias: 'pro', models: [{ provider: 'gw-upstream', modelId: 'm-c' }], strategy: 'failover' },
    { alias: 'flash', models: [{ provider: 'gw-upstream', modelId: 'm-a' }], strategy: 'first' },
  ],
})
eq(pi.readPiModels().providers.router.models.map((m) => m.id), ['pro', 'flash'], 'pi：映射名与顺序随网关映射行自动同步')
writeConfig({
  mappings: [
    { alias: 'flash', models: [{ provider: 'gw-upstream', modelId: 'm-a' }], strategy: 'first' },
    { alias: 'pro', models: [{ provider: 'gw-upstream', modelId: 'm-c' }], strategy: 'failover' },
  ],
})
eq(pi.readPiModels().providers.router.models.map((m) => m.id), ['flash', 'pro'], 'pi：重排映射行后自动同步新顺序')

// ==================== 3. 端口 / 网关 key 变化也同步 ====================
console.log('3. 端口 / key 变化自动同步')
writeConfig({ port: 18999 })
eq(pi.readPiModels().providers.router.baseUrl, 'http://127.0.0.1:18999', 'pi：端口改动写入托管 agent')
writeConfig({ key: 'sk-ccr-rotated' })
eq(pi.readPiModels().providers.router.apiKey, 'sk-ccr-rotated', 'pi：网关 Key 改动写入托管 agent')

// rewriteModel / enabled 不属于同步范围：改它们不重写 agent
console.log('3b. rewriteModel / enabled 不触发同步')
const piFile = path.join(tmp, '.pi', 'agent', 'models.json')
const piMtimeBefore = fs.statSync(piFile).mtimeMs
ok(SVC.flushAutoRouteSync().synced === 0, 'pi：无待执行同步时 flush 返回 0')
SVC.writeAutoRouteConfig({ rewriteModel: false })
SVC.writeAutoRouteConfig({ enabled: false })
const noopFlush = SVC.flushAutoRouteSync()
eq(noopFlush, { synced: 0, failed: [] }, 'pi：rewriteModel / enabled 不排队同步 → flush 返回零值')
ok(fs.statSync(piFile).mtimeMs === piMtimeBefore, 'pi：rewriteModel / enabled 改动不重写 agent 文件')
SVC.writeAutoRouteConfig({ enabled: true })

// ==================== 4. 取消接管的 app 不再被写 ====================
console.log('4. 取消接管后不再同步')
SVC.releaseAutoRouteTakeover('opencode')
ok(!gatewayConfig().takeover.opencode, 'opencode：记录已删除')
const opencodeRouterBefore = JSON.stringify(opencode.readOpencodeConfig().provider.router)
writeConfig({ port: 19111 })
eq(JSON.parse(opencodeRouterBefore).options.baseURL === opencode.readOpencodeConfig().provider.router.options.baseURL, true, 'opencode：已取消接管 → 网关改动不再写它')
eq(pi.readPiModels().providers.router.baseUrl, 'http://127.0.0.1:19111', 'pi：仍在托管 → 继续同步')

// ==================== 5. 手动编辑解除接管 ====================
console.log('5. 手动改 router 条目后解除')
// pi：改 baseUrl
const piModels = pi.readPiModels()
piModels.providers.router.baseUrl = 'http://127.0.0.1:1'
pi.writePiModels(piModels)
const piReleased = SVC.getAutoRouteTakeover('pi')
ok(piReleased.app.released === true, 'pi：改 baseUrl → released')
ok(!piReleased.app.managed, 'pi：released 时 managed 为 false')
ok(!gatewayConfig().takeover.pi, 'pi：记录被删除')
writeConfig({ port: 19222 })
eq(pi.readPiModels().providers.router.baseUrl, 'http://127.0.0.1:1', 'pi：解除后网关改动不再写它')

// opencode：删掉 router 条目
const ocDoc = opencode.readOpencodeConfig()
delete ocDoc.provider.router
opencode.writeOpencodeConfig(ocDoc)
// opencode 已取消接管，这里手动重新下发让它进入托管，再删除条目验证
SVC.dispatchAutoRoute([{ app: 'opencode' }])
ok(SVC.getAutoRouteTakeover('opencode').app.managed, 'opencode：重新下发后恢复托管')
const ocDoc2 = opencode.readOpencodeConfig()
delete ocDoc2.provider.router
opencode.writeOpencodeConfig(ocDoc2)
const ocReleased = SVC.getAutoRouteTakeover('opencode')
ok(ocReleased.app.released === true, 'opencode：删除 router 条目 → released')

// 再次读取：记录已删，不会重复 released
ok(SVC.getAutoRouteTakeover('opencode').app.released === false, 'released 只返回一次（记录已删）')

// ==================== 6. 手动重新下发 = 重新接管 ====================
console.log('6. 再次下发重新接管')
const reDispatch = SVC.dispatchAutoRoute([{ app: 'pi' }])
ok(reDispatch.every((r) => r.ok), 'pi：重新下发成功')
const piAgain = SVC.getAutoRouteTakeover('pi')
ok(piAgain.app.managed === true && piAgain.app.state === 'ok', 'pi：重新下发后回到 state:ok')
eq(pi.readPiModels().providers.router.baseUrl, 'http://127.0.0.1:19222', 'pi：重新下发覆盖了手动改动')
// 只重下发的 app 被重置，未选中的保持原状
ok(!SVC.getAutoRouteTakeover('opencode').app.managed, 'opencode：没被选中 → 仍未接管')

// ==================== 7. 换默认模型 / 停用供应商不解除 ====================
console.log('7. 换默认模型 / 停用供应商不算手动编辑')
// 先让 router 成为 pi 的默认供应商，再下发：重建时要继承这个「生效中」状态
const piSettings0 = pi.readPiSettings()
pi.writePiSettings({ ...piSettings0, defaultProvider: 'router', defaultModel: 'm-a' })
SVC.dispatchAutoRoute([{ app: 'pi' }])
const piSettings = pi.readPiSettings()
eq(piSettings.defaultProvider, 'router', 'pi：router 是默认供应商（继承自下发）')
const currentDefault = piSettings.defaultModel
const otherModel = pi.readPiModels().providers.router.models.find((m) => m.id !== currentDefault)
const piAfterDefault = { ...piSettings, defaultModel: otherModel.id }
pi.writePiSettings(piAfterDefault)
ok(SVC.getAutoRouteTakeover('pi').app.managed === true, 'pi：在已下发模型之间换默认模型 → 仍托管')

const minimaxKey = minimax.providerKeyFor('router')
const mmDoc = minimax.readMinimaxConfig()
mmDoc.custom_provider[minimaxKey].enabled = false
minimax.writeMinimaxConfig(mmDoc)
ok(SVC.getAutoRouteTakeover('minimax').app.managed === true, 'minimax：停用 router 供应商 → 仍托管')
writeConfig({ port: 19333 })
const mmAfter = minimax.getMinimaxProviderList().find((p) => p.id === minimaxKey)
ok(mmAfter.enabled === false, 'minimax：自动同步后停用开关保持原样')

// ==================== 8. 同步失败 → error，且不被当成手动编辑 ====================
console.log('8. 同步失败进入 error')
// 把 pi 的 models.json 改成只读文件，让下一次同步写文件失败
//（root 下 chmod 不生效，此时跳过该段并在输出里说明）
const piModelsPath = path.join(tmp, '.pi', 'agent', 'models.json')
const originalFileMode = fs.statSync(piModelsPath).mode
let readonlyBlocked = false
try {
  fs.chmodSync(piModelsPath, 0o400)
  readonlyBlocked = true
} catch (e) { /* ignore */ }
if (readonlyBlocked) {
  const writable = (() => {
    try {
      fs.writeFileSync(piModelsPath, 'probe')
      return true
    } catch (e) {
      return false
    }
  })()
  if (!writable) {
    writeConfig({ port: 19444 })
    const errState = gatewayConfig().takeover.pi
    ok(errState && errState.state === 'error', 'pi：写文件失败 → 记录 state:error')
    ok(!!errState.error, 'pi：error 里带失败原因')
    const asRead = SVC.getAutoRouteTakeover('pi')
    ok(asRead.app.managed === true && asRead.app.state === 'error', 'pi：error 记录仍返回 managed=true / state=error')
    ok(asRead.app.released === false, 'pi：error 记录不被当成手动编辑删除')
    ok(!!gatewayConfig().takeover.pi, 'pi：error 记录仍在库里')
    // 重试成功后回到 ok
    fs.chmodSync(piModelsPath, originalFileMode)
    const retry = SVC.dispatchAutoRoute([{ app: 'pi' }])
    ok(retry.every((r) => r.ok), 'pi：恢复写权限后重试成功')
    eq(gatewayConfig().takeover.pi.state, 'ok', 'pi：重试后记录回到 state:ok')
  } else {
    fs.chmodSync(piModelsPath, originalFileMode)
    fs.writeFileSync(piModelsPath, JSON.stringify(pi.readPiModels(), null, 2))
    console.log('  - 跳过：当前环境（可能以 root 运行）对只读文件仍可写入')
  }
} else {
  console.log('  - 跳过：当前环境无法设置只读文件')
}

// ==================== 9. 映射清空的中间状态不打成 error ====================
console.log('9. 清空映射的中间状态不打成 error')
// 重新下发以保证 pi 处于托管
SVC.dispatchAutoRoute([{ app: 'pi' }])
const okBeforeEmpty = gatewayConfig().takeover.pi.state
writeConfig({ mode: 'mapping', mappings: [] })
const stillOk = gatewayConfig().takeover.pi.state
ok(okBeforeEmpty === 'ok' && stillOk === 'ok', 'pi：网关暂时没有可用映射 → 托管记录保持 ok（不当成同步失败）')
writeConfig({
  mode: 'direct',
  mappings: [],
  selection: [{ provider: 'gw-upstream', modelId: 'm-a' }],
})

// ==================== 10. 自动同步的 250ms 尾随合并 ====================
console.log('10. 自动同步合并（debounce）')
// 先让网关回到有托管、可同步的状态
writeCommonProviders([makeProvider(['m-a', 'm-b', 'm-c'])])
writeConfig({ mode: 'direct', mappings: [], key: 'sk-ccr-testkey', selection: [{ provider: 'gw-upstream', modelId: 'm-a' }] })
const managedBeforeDebounce = Object.values(gatewayConfig().takeover).filter((r) => r.state === 'ok').length
const piAtBefore = gatewayConfig().takeover.pi.at
ok(managedBeforeDebounce >= 1, `当前有 ${managedBeforeDebounce} 个托管中的 agent`)

// 连续 3 次改同一份配置（模拟输入框每按键落库），不手动 flush
for (const alias of ['p', 'px', 'prox']) {
  SVC.writeAutoRouteConfig({
    mode: 'mapping',
    mappings: [{ alias, models: [{ provider: 'gw-upstream', modelId: 'm-c' }], strategy: 'first' }],
  })
}
// 写配置立即落库、返回值语义不变
eq(gatewayConfig().mappings[0].alias, 'prox', '连续写：最后一次配置已立即落库')
// 排队中的同步还没执行：agent 侧仍是旧内容
eq(pi.readPiModels().providers.router.models.map((m) => m.id), ['m-a'], '连续写 3 次后 agent 仍是旧内容（同步已排队）')
// 待执行时 flush 的 synced 应等于托管中的 agent 数
const flushed = SVC.flushAutoRouteSync()
eq(flushed.synced, managedBeforeDebounce, 'flush 返回的 synced = 托管中的 agent 数')
eq(flushed.failed, [], 'flush 没有失败项')
// 只重建一次：所有托管 app 的 at 都刷新，且 agent 用的是最后一份配置
eq(pi.readPiModels().providers.router.models.map((m) => m.id), ['prox'], 'flush 后 agent 用最后一次配置（不是中间态 p / px）')
ok(gatewayConfig().takeover.pi.at > piAtBefore, 'flush 刷新了托管记录时间戳')
eq(SVC.flushAutoRouteSync(), { synced: 0, failed: [] }, '队列已清空后再次 flush 返回零值')

// 「只重建一次」的证明：用 dispatch 内部的重建次数计数器（不依赖时钟，稳定可断言）
const runsBefore = dispatch.getAutoRouteSyncRuns()
for (const alias of ['a', 'ab', 'abc', 'abcd']) {
  SVC.writeAutoRouteConfig({
    mode: 'mapping',
    mappings: [{ alias, models: [{ provider: 'gw-upstream', modelId: 'm-c' }], strategy: 'first' }],
  })
}
eq(dispatch.getAutoRouteSyncRuns(), runsBefore, '4 次连写期间没有发生重建')
const once = SVC.flushAutoRouteSync()
eq(dispatch.getAutoRouteSyncRuns() - runsBefore, 1, '4 次连写后 flush 只触发一次重建')
eq(once.synced, managedBeforeDebounce, '一次重建覆盖全部托管 agent')
eq(pi.readPiModels().providers.router.models.map((m) => m.id), ['abcd'], '合并后 agent 与最后一次配置一致')

// 手动下发前会先 flush：排队中的同步不会在下发之后用旧配置覆盖 agent
console.log('10b. 下发前先 flush 排队中的同步')
SVC.writeAutoRouteConfig({
  mode: 'mapping',
  mappings: [{ alias: 'queued', models: [{ provider: 'gw-upstream', modelId: 'm-a' }], strategy: 'first' }],
})
ok(pi.readPiModels().providers.router.models.map((m) => m.id).join() !== 'queued', '下发前 agent 仍是被排队前的状态')
const dispatchAfterQueue = SVC.dispatchAutoRoute([{ app: 'pi' }])
ok(dispatchAfterQueue.every((r) => r.ok), 'pi：有排队同步时手动下发成功')
eq(pi.readPiModels().providers.router.models.map((m) => m.id), ['queued'], 'pi：下发用的是当前配置（排队内容已先行落地）')

// ==================== 11. 旧配置缺 takeover 字段 ====================
console.log('11. 旧配置兼容')
putDoc({ _id: CONFIG_DOC_ID, data: { enabled: true, port: 17877, key: 'sk-x', mode: 'direct', selection: [], mappings: [], mappingSeeded: true } })
const legacyRead = autoroute.readAutoRouteConfig()
eq(legacyRead.takeover, {}, '旧配置缺 takeover → 视为空表')
const legacyTakeover = SVC.getAutoRouteTakeover()
eq(legacyTakeover.apps, {}, '没有记录时清单为空')
ok(legacyTakeover.enabled === false, '没有记录时 enabled=false')

// ==================== 12. 结尾不留挂起的定时器 ====================
// 写一次配置会排一个 250ms 的合并定时器：这里等到窗口过去，验证它自己执行完并清空队列，
// npm test 因此不会因为待执行的合并而拖延（定时器本身也 unref 过）。
console.log('12. 合并窗口自然执行后队列为空')
SVC.writeAutoRouteConfig({
  mode: 'direct',
  mappings: [],
  selection: [{ provider: 'gw-upstream', modelId: 'm-a' }],
})
const waitWindow = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
waitWindow(400).then(() => {
  eq(SVC.flushAutoRouteSync(), { synced: 0, failed: [] }, '合并窗口执行完后队列为空（没有挂起的定时器）')
  console.log(`\n通过 ${passed}/${passed + failed}`)
  process.exit(failed === 0 ? 0 : 1)
})


