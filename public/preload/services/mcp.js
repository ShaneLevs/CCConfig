const db = require('./db')
const path = require('node:path')
const { getNativeId, getMcpServers, upsertMcpServer, deleteMcpServer } = require('./config')
const { t } = require('./i18n')
const netGuard = require('./net-guard')

// MCP SDK
let _mcpClient, _mcpStdio, _mcpStreamableHttp, _mcpSSE
try {
  _mcpClient = require('@modelcontextprotocol/sdk/client')
  _mcpStdio = require('@modelcontextprotocol/sdk/client/stdio.js')
  _mcpStreamableHttp = require('@modelcontextprotocol/sdk/client/streamableHttp.js')
  _mcpSSE = require('@modelcontextprotocol/sdk/client/sse.js')
} catch (e) {
  console.warn('MCP SDK not available, tool discovery will be disabled:', e.message)
}

const MCP_SCOPES = new Set(['claude', 'common', 'opencode', 'grok', 'cline', 'commandcode'])

const asObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : null

const guardedMcpFetch = (input, init = {}) => netGuard.guardedFetch(input, {
  ...init,
  redirect: 'manual',
})

const isAllowedMcpCommand = (command) => {
  const value = String(command || '').trim()
  if (!value || /[;&|`$<>\r\n]/.test(value)) return false
  if (/^~[\\/]/.test(value)) return true
  if (/[/\\]/.test(value)) return path.isAbsolute(value) || /^[A-Za-z]:[\\/]/.test(value)
  return /^[A-Za-z0-9._-]+$/.test(value)
}

// 只继承 SDK 认可的安全基础变量，再叠加该服务器显式配置的 env。
// 不执行登录 shell，也不把整个进程环境（含 API Key）传给子进程。
const _getMcpEnv = (ownEnv) => {
  const { getDefaultEnvironment } = _mcpStdio || {}
  const env = typeof getDefaultEnvironment === 'function'
    ? { ...getDefaultEnvironment() }
    : {}
  for (const [key, value] of Object.entries(asObject(ownEnv) || {})) {
    if (key && value != null) env[String(key)] = String(value)
  }
  return env
}

const getStoredMcpConfig = (scope, name) => {
  const serverName = String(name || '').trim()
  if (!serverName || !MCP_SCOPES.has(scope)) throw new Error(t('service.mcp.notFound'))

  if (scope === 'claude') return asObject(getMcpServers()[serverName])
  if (scope === 'common') {
    const { getCommonMcpServers } = require('./common')
    return asObject(getCommonMcpServers()[serverName])
  }
  if (scope === 'opencode') {
    const opencode = require('./opencode')
    const raw = asObject(opencode.getOpencodeMcpServer(serverName))
    if (!raw) return null
    if (raw.type === 'remote' || (!raw.type && raw.url)) {
      return { type: 'http', url: raw.url, headers: raw.headers }
    }
    const command = Array.isArray(raw.command)
      ? raw.command.map(String)
      : String(raw.command || '').trim().split(/\s+/).filter(Boolean)
    return {
      type: 'stdio',
      command: command[0] || '',
      args: command.slice(1),
      env: raw.environment || raw.env,
    }
  }
  if (scope === 'grok') {
    const grok = require('./grok')
    const raw = grok.getGrokMcpServer(serverName)
    return raw ? grok.toGenericMcpConfig(raw) : null
  }
  if (scope === 'cline') {
    const cline = require('./cline')
    const raw = cline.getClineMcpServer(serverName)
    return raw ? cline.toGenericClineMcp(raw) : null
  }
  const commandCode = require('./command-code')
  const raw = commandCode.getCommandCodeMcpServer(serverName)
  return raw ? commandCode.getCommandCodeMcpConfigFor(raw) : null
}

const getDisabledMcpServers = () => {
  try {
    const prefix = `ccconfig_mcp_disabled_${getNativeId()}_`
    return db.allDocs()
      .filter(d => d._id.startsWith(prefix))
      .map(d => ({ name: d.name, config: d.config, updatedAt: d.updatedAt }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  } catch (error) {
    console.error('获取关闭的 MCP 配置失败:', error)
    return []
  }
}

const disableMcpServer = (name) => {
  try {
    const config = getMcpServers()
    if (!config[name]) return { success: false, error: t('service.mcp.notFound') }

    const nativeId = getNativeId()
    const docId = `ccconfig_mcp_disabled_${nativeId}_${name}`
    const existingDoc = db.get(docId)
    const doc = { _id: docId, name, config: config[name], nativeId, updatedAt: Date.now() }
    if (existingDoc) doc._rev = existingDoc._rev

    const result = db.put(doc)
    if (!result.ok) return { success: false, error: t('service.mcp.saveDbFailed') }

    deleteMcpServer(name)
    return { success: true }
  } catch (error) {
    console.error('关闭 MCP 失败:', error)
    return { success: false, error: error.message }
  }
}

const enableMcpServer = (name) => {
  try {
    const docId = `ccconfig_mcp_disabled_${getNativeId()}_${name}`
    const doc = db.get(docId)
    if (!doc) return { success: false, error: t('service.mcp.dbNotFound') }

    const success = upsertMcpServer(name, doc.config)
    if (!success) return { success: false, error: t('service.mcp.writeConfigFailed') }

    db.remove(docId)
    return { success: true }
  } catch (error) {
    console.error('开启 MCP 失败:', error)
    return { success: false, error: error.message }
  }
}

const deleteDisabledMcpServer = (name) => {
  try {
    const docId = `ccconfig_mcp_disabled_${getNativeId()}_${name}`
    const doc = db.get(docId)
    if (!doc) return { success: false, error: t('service.mcp.configNotFound') }
    const result = db.remove(docId)
    return { success: result.ok, error: result.ok ? null : t('service.mcp.deleteFailed') }
  } catch (error) {
    console.error('删除关闭的 MCP 配置失败:', error)
    return { success: false, error: error.message }
  }
}

const getAllMcpServersWithStatus = () => {
  try {
    const enabledServers = getMcpServers()
    const disabledServers = getDisabledMcpServers()
    const result = []

    for (const [name, config] of Object.entries(enabledServers)) {
      result.push({ name, config, enabled: true })
    }

    for (const server of disabledServers) {
      if (!enabledServers[server.name]) {
        result.push({ name: server.name, config: server.config, enabled: false, updatedAt: server.updatedAt })
      }
    }

    return result.sort((a, b) => a.name.localeCompare(b.name))
  } catch (error) {
    console.error('获取 MCP 状态列表失败:', error)
    return []
  }
}

const _tryConnectHttp = async (client, config) => {
  const { StreamableHTTPClientTransport } = _mcpStreamableHttp
  const transport = new StreamableHTTPClientTransport(netGuard.assertSafeUrl(config.url), {
    requestInit: config.headers ? { headers: config.headers } : undefined,
    fetch: guardedMcpFetch,
  })
  await client.connect(transport)
}

const _tryConnectSSE = async (client, config) => {
  const { SSEClientTransport } = _mcpSSE
  const transport = new SSEClientTransport(netGuard.assertSafeUrl(config.url), {
    requestInit: config.headers ? { headers: config.headers } : undefined,
    fetch: guardedMcpFetch,
  })
  await client.connect(transport)
}

const getMcpServerTools = async (request) => {
  if (!_mcpClient) {
    return { success: false, error: t('service.mcp.sdkMissing') }
  }
  const input = asObject(request)
  if (!input || input.config !== undefined) {
    return { success: false, error: t('service.mcp.notFound') }
  }
  const keys = Object.keys(input)
  const scope = String(input.scope || '')
  const name = String(input.name || '').trim()
  if (!MCP_SCOPES.has(scope) || !name || keys.some((key) => key !== 'scope' && key !== 'name')) {
    return { success: false, error: t('service.mcp.notFound') }
  }
  let client = null
  try {
    const config = getStoredMcpConfig(scope, name)
    if (!config) return { success: false, error: t('service.mcp.notFound') }

    const { Client } = _mcpClient
    client = new Client({ name: 'ccconfig', version: '1.0.0' })

    if (config.type === 'http') {
      // 先尝试 Streamable HTTP，失败后降级到 SSE
      try {
        await _tryConnectHttp(client, config)
      } catch (httpError) {
        try {
          client = new Client({ name: 'ccconfig', version: '1.0.0' })
          await _tryConnectSSE(client, config)
        } catch (sseError) {
          const cause = sseError || httpError
          throw new Error(cause?.message || t('service.mcp.connectFailed'))
        }
      }
    } else {
      if (!isAllowedMcpCommand(config.command)) {
        return { success: false, error: t('service.mcp.notFound') }
      }
      const { StdioClientTransport } = _mcpStdio
      const transport = new StdioClientTransport({
        command: String(config.command),
        args: (Array.isArray(config.args) ? config.args : []).map(String),
        env: _getMcpEnv(config.env),
      })
      await client.connect(transport)
    }

    const result = await client.listTools()
    return { success: true, tools: result.tools || [] }
  } catch (error) {
    return { success: false, error: error.message }
  } finally {
    if (client) {
      try { await client.close() } catch (e) { /* 忽略关闭错误 */ }
    }
  }
}

module.exports = {
  getDisabledMcpServers, disableMcpServer, enableMcpServer,
  deleteDisabledMcpServer, getAllMcpServersWithStatus, getMcpServerTools
}
