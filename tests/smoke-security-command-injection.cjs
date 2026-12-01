// 命令注入回归测试：Pi 扩展来源、Claude marketplace 来源和 CLI 调用必须走参数数组。
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ccconfig-cmd-injection-'))
process.env.HOME = home
process.env.CCCONFIG_DATA_DIR = path.join(home, '.ccconfig')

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
const throws = (fn) => {
  try {
    fn()
    return false
  } catch {
    return true
  }
}

const piCommon = require('../public/preload/services/pi-common')
const { validatePiSource, piPackageDir } = piCommon
const { validateMarketplaceSource } = require('../public/preload/services/plugins')
const piPackageDetail = require('../public/preload/services/pi-package-detail')

console.log('1. Pi 扩展来源白名单')
for (const source of [
  'lodash',
  '@scope/package',
  'npm:lodash',
  'npm:@scope/package@1.2.3',
  'git:github.com/user/repo',
  'git:https://github.com/user/repo.git',
  'https://github.com/user/repo',
  'http://example.com/repo',
  'ssh://git@github.com/user/repo.git',
  'git://github.com/user/repo.git',
  'git@github.com:user/repo.git',
]) {
  ok(!throws(() => validatePiSource(source)), `接受合法来源 ${source}`)
}
for (const source of [
  'https://x; rm -rf ~',
  'foo bar',
  'foo\nbar',
  'foo"bar',
  'npm:../evil',
  'npm:@scope/../evil',
  'npm:..',
  './local-path',
  'git:../repo',
  '$(whoami)',
  'foo|bar',
  'foo&bar',
]) {
  ok(throws(() => validatePiSource(source)), `拒绝非法来源 ${JSON.stringify(source)}`)
}
ok(piPackageDir('npm:lodash') === path.join(home, '.pi', 'agent', 'npm', 'node_modules', 'lodash'), 'npm 包目录拼接正确')
ok(piPackageDir('npm:../evil') === null, '拒绝穿越的包目录')

console.log('2. 包详情入口不再直接拼 source')
{
  const bad = piPackageDetail.getPiExtensionDetail('npm:../../../../etc')
  ok(bad && bad.success === false, 'getPiExtensionDetail 拒绝路径穿越 source')
  const badResource = piPackageDetail.setPiPackageResourceEnabled('npm:../../etc', 'skills', 'x', true)
  ok(badResource && badResource.success === false, 'setPiPackageResourceEnabled 拒绝非法 source')
  const badRel = piPackageDetail.setPiPackageResourceEnabled('lodash', 'skills', '../../etc/passwd', true)
  ok(badRel && badRel.success === false, 'setPiPackageResourceEnabled 拒绝非法资源路径')
}

console.log('3. Claude marketplace 来源白名单')
for (const source of [
  'owner/repo',
  'https://github.com/user/repo.git',
  'ssh://git@github.com/user/repo.git',
  'git@github.com:user/repo.git',
]) {
  ok(validateMarketplaceSource(source).valid === true, `接受合法来源 ${source}`)
}
for (const source of [
  'foo --bar',
  'foo;rm -rf ~',
  'https://x; rm -rf ~',
  'foo"bar',
  'foo\nbar',
  '$(whoami)',
  './relative',
]) {
  ok(validateMarketplaceSource(source).valid === false, `拒绝非法来源 ${JSON.stringify(source)}`)
}

console.log('4. 渲染层 DB 只暴露业务文档')
{
  const { createRendererDb, isAllowedDocId } = require('../public/preload/services/renderer-db')
  const store = new Map()
  const backend = {
    get: (id) => store.get(id) || null,
    put: (doc) => {
      store.set(doc._id, doc)
      return { ok: true, id: doc._id }
    },
    remove: (id) => {
      store.delete(typeof id === 'string' ? id : id._id)
      return { ok: true }
    },
    allDocs: () => [...store.values()],
  }
  const db = createRendererDb(backend)
  ok(isAllowedDocId('ccconfig_config_123'), '允许 Claude 配置文档')
  ok(isAllowedDocId('ccconfig_locale_machine-1'), '允许按机器隔离的偏好文档')
  ok(!isAllowedDocId('ccconfig_subscriptions_machine-1'), '拒绝订阅 Cookie 文档')
  ok(!isAllowedDocId('ccconfig_usage_cache_machine-1'), '拒绝统计缓存文档')
  db.put({ _id: 'ccconfig_config_1', name: 'ok' })
  store.set('ccconfig_subscriptions_machine-1', { _id: 'ccconfig_subscriptions_machine-1' })
  ok(db.allDocs().length === 1, 'allDocs 过滤掉非业务文档')
  ok(throws(() => db.get('ccconfig_subscriptions_machine-1')), 'get 拒绝非业务文档')
  ok(throws(() => db.put({ _id: 'ccconfig_subscriptions_machine-1' })), 'put 拒绝非业务文档')
}

console.log('5. 订阅 Cookie 必须声明主机范围')
{
  const { findCookies } = require('../public/preload/services/browser-cookies')
  const empty = findCookies({ hosts: [], names: ['session'] })
  ok(empty.cookies.length === 0, 'hosts 为空时不遍历 Cookie')
  const noNames = findCookies({ hosts: ['example.com'], names: [] })
  ok(noNames.cookies.length === 0, 'names 为空时不读取 Cookie')
}

console.log('6. 源码不再使用 shell 拼接')
{
  const piCommonSource = fs.readFileSync(path.join(__dirname, '../public/preload/services/pi-common.js'), 'utf8')
  const piSource = fs.readFileSync(path.join(__dirname, '../public/preload/services/pi.js'), 'utf8')
  const pluginSource = fs.readFileSync(path.join(__dirname, '../public/preload/services/plugins.js'), 'utf8')
  ok(!/shell:\s*true/.test(piCommonSource), 'pi-common 不启用 shell')
  ok(!/shell:\s*true/.test(piSource), 'pi.js 不启用 shell')
  ok(!/\bexecSync\s*\(/.test(pluginSource), 'plugins.js 不使用 execSync')
  ok(/execFileSync\(/.test(pluginSource), 'plugins.js 使用参数数组执行')
}

fs.rmSync(home, { recursive: true, force: true })
console.log(`\n通过 ${passed} / ${passed + failed}`)
if (failed) process.exit(1)
