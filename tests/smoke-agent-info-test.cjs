// Agent 安装检测冒烟测试：node tests/smoke-agent-info-test.cjs（仓库根目录运行）
// 重点锁定：
//   1. 双形态 Agent（Reasonix：CLI + 桌面客户端）两种路径都要探测，任一存在即算已安装
//   2. forms 分别回传 cli / desktop 各自的 installed 与 version，供设置页并排展示
//   3. 单形态 Agent 只回传 cli 一段，设置页仍走原来的「已安装 · vX」
//   4. AGENTS 表里 Reasonix 的桌面版应用名与客户端真实名称一致（Reasonix Studio）
//   5. OpenCode 同时探测 CLI 与桌面版应用：四种组合（仅 CLI / 仅桌面版 / 都有 / 都没有）
//      各有一行摘要，且共享同一份配置目录（设置页与配置页取同一路径）
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { probeAgent, AGENTS } = require('../public/preload/services/agent-info.js')

const results = []
const check = async (name, fn) => {
  try { await fn(); results.push(['PASS', name]) }
  catch (e) { results.push(['FAIL', name + ' — ' + e.message]) }
}

const MISSING = 'ccconfig-no-such-command-xyz'
const env = process.env

const main = async () => {
  await check('Reasonix 在 AGENTS 表里同时声明 CLI 与桌面版', () => {
    const agent = AGENTS.find((a) => a.id === 'reasonix')
    assert.ok(agent, 'AGENTS 必须包含 reasonix')
    assert.deepStrictEqual(agent.cli, ['reasonix'])
    assert.ok(
      (agent.desktop || []).includes('Reasonix Studio'),
      `桌面版应用名应为 Reasonix Studio，实际 ${JSON.stringify(agent.desktop)}`,
    )
  })

  await check('单形态 Agent 只回传 cli 段（设置页保持原展示）', async () => {
    const r = await probeAgent({ id: 'node', cli: ['node'] }, env)
    assert.strictEqual(r.installed, true)
    assert.deepStrictEqual(Object.keys(r.forms), ['cli'])
    assert.strictEqual(r.forms.cli.installed, true)
    assert.ok(r.version, '应解析到 CLI 版本')
  })

  await check('双形态 Agent：CLI 在、桌面版不在 → forms 两段且各自状态正确', async () => {
    const r = await probeAgent(
      { id: 'x', cli: ['node'], desktop: ['AgentDeckNoSuchApp'] },
      env,
    )
    assert.strictEqual(r.installed, true)
    assert.deepStrictEqual(Object.keys(r.forms).sort(), ['cli', 'desktop'])
    assert.strictEqual(r.forms.cli.installed, true)
    assert.strictEqual(r.forms.desktop.installed, false)
    assert.strictEqual(r.forms.desktop.version, '')
  })

  await check('双形态 Agent：两者都不在 → installed=false，forms 仍带两段（都是未安装）', async () => {
    const r = await probeAgent(
      { id: 'x', cli: [MISSING], desktop: ['AgentDeckNoSuchApp'] },
      env,
    )
    assert.strictEqual(r.installed, false)
    assert.strictEqual(r.version, '')
    assert.strictEqual(r.forms.cli.installed, false)
    assert.strictEqual(r.forms.desktop.installed, false)
  })

  await check('CLI 探测与桌面版探测并行：二者耗时接近单个超时，而不是相加', async () => {
    const started = Date.now()
    await probeAgent({ id: 'x', cli: [MISSING], desktop: ['AgentDeckNoSuchApp'] }, env)
    const ms = Date.now() - started
    // 串行时至少两次 ENOENT 查找 + 一次 plutil 调用；并行下应远低于单次 3s 超时
    assert.ok(ms < 3000, `耗时 ${ms}ms 超过单次探测超时`)
  })

  // ==================== OpenCode：CLI + 桌面版四种组合 ====================
  // 用临时目录里伪造的 OpenCode.app 覆盖 macOS 应用目录，CLI 用 PATH 上的 node / 不存在的命令模拟，
  // 因此不需要真的安装 / 卸载 OpenCode，也不会读真实的 /Applications。

  const opencodeAgent = AGENTS.find((a) => a.id === 'opencode')
  const tempRoots = []
  const makeRoot = (prefix) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
    tempRoots.push(dir)
    return dir
  }
  const fakeRoot = makeRoot('ccconfig-oc-apps-')
  const fakeApp = path.join(fakeRoot, 'OpenCode.app')
  const makeFakeApp = (version) => {
    fs.rmSync(fakeApp, { recursive: true, force: true })
    fs.mkdirSync(path.join(fakeApp, 'Contents'), { recursive: true })
    fs.writeFileSync(
      path.join(fakeApp, 'Contents', 'Info.plist'),
      `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleShortVersionString</key><string>${version}</string>
</dict></plist>`,
    )
  }
  const probeOpenCode = (cliCmds, macRoots) =>
    probeAgent({ id: 'opencode', cli: cliCmds, desktop: opencodeAgent.desktop }, env, { macRoots })

  await check('OpenCode 在 AGENTS 表里同时声明 CLI 与桌面版', () => {
    assert.ok(opencodeAgent, 'AGENTS 必须包含 opencode')
    assert.deepStrictEqual(opencodeAgent.cli, ['opencode'])
    assert.ok(opencodeAgent.desktop.includes('OpenCode'), `实际 ${JSON.stringify(opencodeAgent.desktop)}`)
  })

  await check('OpenCode：CLI 在、桌面版不在 → 已安装，仅 CLI 一段有版本', async () => {
    // 空目录：伪造 app 不存在，真实 /Applications 也不参与
    const emptyRoot = makeRoot('ccconfig-oc-empty-')
    const r = await probeOpenCode(['node'], [emptyRoot])
    assert.strictEqual(r.installed, true)
    assert.strictEqual(r.forms.cli.installed, true)
    assert.strictEqual(r.forms.desktop.installed, false)
    assert.ok(r.forms.cli.version, 'CLI 版本应来自 node --version')
    assert.strictEqual(r.version, r.forms.cli.version)
  })

  await check('OpenCode：桌面版在、CLI 不在 → 已安装，版本取自应用包', async () => {
    makeFakeApp('2.4.4')
    const r = await probeOpenCode([MISSING], [fakeRoot])
    assert.strictEqual(r.installed, true)
    assert.strictEqual(r.forms.cli.installed, false)
    assert.strictEqual(r.forms.desktop.installed, true)
    assert.strictEqual(r.forms.desktop.version, '2.4.4')
    assert.strictEqual(r.version, '2.4.4')
  })

  await check('OpenCode：两者都在 → 已安装，两种形态各自带版本', async () => {
    makeFakeApp('2.4.5')
    const r = await probeOpenCode(['node'], [fakeRoot])
    assert.strictEqual(r.installed, true)
    assert.strictEqual(r.forms.cli.installed, true)
    assert.strictEqual(r.forms.desktop.installed, true)
    assert.strictEqual(r.forms.desktop.version, '2.4.5')
    // 版本优先取 CLI（与原口径一致），桌面版版本留在 forms.desktop 里
    assert.strictEqual(r.version, r.forms.cli.version)
  })

  await check('OpenCode：两者都不在 → 未安装，forms 带两段且都是 false', async () => {
    const emptyRoot = makeRoot('ccconfig-oc-none-')
    const r = await probeOpenCode([MISSING], [emptyRoot])
    assert.strictEqual(r.installed, false)
    assert.strictEqual(r.version, '')
    assert.strictEqual(r.forms.cli.installed, false)
    assert.strictEqual(r.forms.desktop.installed, false)
  })

  await check('OpenCode 桌面版只认完整 App Bundle：空壳目录不算安装', async () => {
    const shellRoot = makeRoot('ccconfig-oc-shell-')
    fs.mkdirSync(path.join(shellRoot, 'OpenCode.app', 'Contents'), { recursive: true })
    const r = await probeOpenCode([MISSING], [shellRoot])
    assert.strictEqual(r.forms.desktop.installed, false)
    assert.strictEqual(r.installed, false)
  })

  await check('OpenCode 配置目录与 CLI/桌面版来源无关：始终是 HOME 下的同一份', () => {
    // 配置读取用 window.utools.getPath('home')，与探测到哪种形态无关（两种形态共用一份配置）
    global.window = global.window || {}
    const fakeHome = makeRoot('ccconfig-oc-home-')
    window.utools = { getPath: () => fakeHome }
    const opencode = require('../public/preload/services/opencode.js')
    assert.strictEqual(
      opencode.getOpencodeConfigPath(),
      path.join(fakeHome, '.config', 'opencode', 'opencode.json'),
    )
    delete global.window.utools
  })

  // ==================== 设置页摘要：四种组合各一行、不出现矛盾结论 ====================
  // 直接调用渲染层用的纯函数，锁定文案（不依赖 Vue 运行时）。
  const { summarizeInstallForms } = await import('../src/utils/agentInstallStatus.js')
  const labels = { cli: 'CLI', desktop: '客户端' }
  const fakeT = (key, params) => `__${key}__${params ? JSON.stringify(params) : ''}`

  await check('设置页摘要：仅 CLI / 仅桌面版 / 都有 / 都没有', () => {
    const onlyCli = summarizeInstallForms(
      { forms: { cli: { installed: true, version: '1.0.0' }, desktop: { installed: false, version: '' } } },
      labels,
      fakeT,
    )
    assert.ok(onlyCli.startsWith('CLI v1.0.0'), onlyCli)
    assert.ok(onlyCli.includes('"forms":"客户端"'), `应标注缺少客户端：${onlyCli}`)

    const onlyDesktop = summarizeInstallForms(
      { forms: { cli: { installed: false, version: '' }, desktop: { installed: true, version: '2.4.4' } } },
      labels,
      fakeT,
    )
    assert.ok(onlyDesktop.startsWith('客户端 v2.4.4'), onlyDesktop)
    assert.ok(onlyDesktop.includes('"forms":"CLI"'), `应标注缺少 CLI：${onlyDesktop}`)

    const both = summarizeInstallForms(
      { forms: { cli: { installed: true, version: '1.0.0' }, desktop: { installed: true, version: '2.4.4' } } },
      labels,
      fakeT,
    )
    assert.strictEqual(both, 'CLI v1.0.0 · 客户端 v2.4.4')

    const none = summarizeInstallForms(
      { forms: { cli: { installed: false, version: '' }, desktop: { installed: false, version: '' } } },
      labels,
      fakeT,
    )
    assert.strictEqual(none, '', '都没有时不产出摘要，交给模板显示「未安装」')
  })

  await check('设置页摘要：单形态 Agent 返回空串（保持原「已安装 · vX」）', () => {
    const single = summarizeInstallForms(
      { forms: { cli: { installed: true, version: '1.0.0' } } },
      labels,
      fakeT,
    )
    assert.strictEqual(single, '')
  })

  tempRoots.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }))
  let failed = 0
  for (const [status, name] of results) {
    if (status === 'FAIL') failed++
    console.log(`${status === 'PASS' ? '✓' : '✗'} ${name}`)
  }
  console.log(`\n${results.length - failed}/${results.length} 通过`)
  if (failed) process.exit(1)
}

main()
