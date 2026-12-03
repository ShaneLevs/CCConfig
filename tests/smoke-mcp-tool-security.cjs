// MCP 工具查看边界：只接受 scope + name，执行参数必须来自已保存配置。
// 同时验证旧式 config 入参、私网 HTTP 地址和未经配置的字段都无法启动连接。
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'ccconfig-mcp-security-home-'))
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ccconfig-mcp-security-data-'))
process.env.CCCONFIG_DATA_DIR = DATA
process.env.CLAUDE_CONFIG_DIR = path.join(HOME, '.claude')
process.env.OPENCODE_CONFIG_DIR = path.join(HOME, '.config', 'opencode')
process.env.CLINE_DIR = path.join(HOME, '.cline')
process.env.GROK_HOME = path.join(HOME, '.grok')
process.env.COMMANDCODE_HOME = path.join(HOME, '.commandcode')

global.window = {
  utools: {
    getPath: () => HOME,
    getNativeId: () => 'mcp-security-test',
    shellOpenPath() {},
    db: {
      get: () => null,
      put: () => ({ ok: true }),
      remove: () => ({ ok: true }),
      allDocs: () => [],
    },
  },
}

let passed = 0
let failed = 0
const ok = (condition, name, detail) => {
  if (condition) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failed++
    console.error(`  ✗ ${name}${detail ? `（${detail}）` : ''}`)
  }
}

;(async () => {
  const mcp = require('../public/preload/services/mcp')
  const legacy = await mcp.getMcpServerTools({ type: 'stdio', command: process.execPath, args: ['-e', 'process.exit(0)'] })
  ok(!legacy.success, '拒绝旧式 config 入参')

  const invalidScope = await mcp.getMcpServerTools({ scope: 'unknown', name: 'missing' })
  ok(!invalidScope.success, '拒绝未知作用域')

  const missing = await mcp.getMcpServerTools({ scope: 'claude', name: 'missing' })
  ok(!missing.success, '拒绝不存在的服务器')

  const commonServers = {
    private: { type: 'http', url: 'http://127.0.0.1:17877/mcp', headers: {} },
  }
  const mutable = require('../public/preload/services/common')
  const descriptor = Object.getOwnPropertyDescriptor(mutable, 'getCommonMcpServers')
  Object.defineProperty(mutable, 'getCommonMcpServers', { value: () => commonServers, configurable: true })
  const privateResult = await mcp.getMcpServerTools({ scope: 'common', name: 'private' })
  if (descriptor) Object.defineProperty(mutable, 'getCommonMcpServers', descriptor)
  else delete mutable.getCommonMcpServers
  ok(!privateResult.success, 'HTTP 私网地址被拒绝', privateResult.error)

  fs.rmSync(HOME, { recursive: true, force: true })
  fs.rmSync(DATA, { recursive: true, force: true })
  console.log(`\n通过 ${passed} / ${passed + failed}`)
  if (failed) process.exit(1)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
