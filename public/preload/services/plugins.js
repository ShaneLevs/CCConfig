const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const { t } = require('./i18n')
const { isDirEntry, isFileEntry } = require('./fs-utils')

const HOME = () => require('os').homedir()
const CLAUDE_CONFIG_DIR = () => process.env.CLAUDE_CONFIG_DIR || path.join(HOME(), '.claude')
const PLUGINS_DIR = () => path.join(CLAUDE_CONFIG_DIR(), 'plugins')
const KNOWN_MARKETPLACES_PATH = () => path.join(PLUGINS_DIR(), 'known_marketplaces.json')
const PLUGIN_CMD_TIMEOUT = 30_000 // 30 秒超时

// ==================== 工具函数 ====================

const readJson = (filePath) => {
  try {
    if (!fs.existsSync(filePath)) return null
    return JSON.parse(fs.readFileSync(filePath, { encoding: 'utf-8' }))
  } catch { return null }
}

const listSubdirNames = (dir) => {
  try {
    if (!fs.existsSync(dir)) return []
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter(d => isDirEntry(dir, d))
      .map(d => d.name)
  } catch { return [] }
}

const visitMdStems = (dir, prefix, depth, visitor) => {
  try {
    if (!fs.existsSync(dir) || depth > 5) return
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (isDirEntry(dir, entry)) {
        visitMdStems(path.join(dir, entry.name), prefix + entry.name + '/', depth + 1, visitor)
      } else if (isFileEntry(dir, entry) && entry.name.endsWith('.md')) {
        visitor(prefix + entry.name.replace(/\.md$/, ''), depth)
      }
    }
  } catch { /* ignore */ }
}

// ==================== 组件发现 ====================

const discoverPluginComponents = (pluginDir, lspServersJson) => {
  const skills = listSubdirNames(path.join(pluginDir, 'skills'))

  const commands = []
  visitMdStems(path.join(pluginDir, 'commands'), '', 0, (name) => commands.push(name))

  const agents = []
  visitMdStems(path.join(pluginDir, 'agents'), '', 0, (name) => agents.push(name))

  let hooks = []
  const hooksDir = path.join(pluginDir, 'hooks')
  if (fs.existsSync(hooksDir)) {
    try {
      hooks = fs.readdirSync(hooksDir, { withFileTypes: true })
        .filter(d => isFileEntry(hooksDir, d) && !d.name.endsWith('.json') && !d.name.endsWith('.cmd'))
        .map(d => d.name)
    } catch { /* ignore */ }
  }
  if (hooks.length === 0 && fs.existsSync(path.join(pluginDir, 'hooks.json'))) {
    hooks = ['hooks.json']  // 有配置但无独立脚本时给个标记
  }

  let mcpServers = []
  const mcpJson = readJson(path.join(pluginDir, '.mcp.json'))
  if (mcpJson && typeof mcpJson === 'object' && !Array.isArray(mcpJson)) {
    mcpServers = Object.keys(mcpJson)
  }

  let lspServers = []
  if (lspServersJson && typeof lspServersJson === 'object' && !Array.isArray(lspServersJson)) {
    lspServers = Object.keys(lspServersJson)
  }

  return { skills, commands, agents, hooks, mcpServers, lspServers }
}

// ==================== 输入校验 ====================

const validatePluginName = (name) => {
  if (!name || name.length === 0) return { valid: false, error: t('service.plugin.nameRequired') }
  if (name.length > 256) return { valid: false, error: t('service.plugin.nameTooLong') }
  const valid = [...name].every(c => /[a-zA-Z0-9\-_.@/]/.test(c))
  if (!valid) return { valid: false, error: t('service.plugin.nameInvalidChars', { name }) }
  return { valid: true }
}

const validateScope = (scope) => {
  if (!['user', 'project', 'local', 'managed'].includes(scope)) {
    return {
      valid: false,
      error: t('service.plugin.invalidScope', { scope }),
    }
  }
  return { valid: true }
}

const SOURCE_REPO_URL_RE =
  /^(?:(?:https?|ssh|git):\/\/|git\+https:\/\/|git\+ssh:\/\/)[A-Za-z0-9._~@-]+(?::\d+)?(?:\/[A-Za-z0-9._~@%+-]+)*\/?$/i
const SOURCE_SCP_GIT_RE = /^git@[A-Za-z0-9.-]+:[A-Za-z0-9._~/-]+$/
const SOURCE_GITHUB_SHORT_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const SOURCE_META_RE = /[\s;&|`$(){}<>"'\\]/

const validateMarketplaceSource = (source) => {
  if (typeof source !== 'string' || source.length === 0) {
    return { valid: false, error: t('service.plugin.sourceRequired') }
  }
  if (source.length > 1024) {
    return { valid: false, error: t('service.plugin.sourceTooLong') }
  }
  if (source !== source.trim()) {
    return { valid: false, error: t('service.plugin.sourceInvalid') }
  }
  if (SOURCE_META_RE.test(source)) {
    const char = source.match(SOURCE_META_RE)[0]
    return {
      valid: false,
      error: t('service.plugin.sourceInvalidChars', { char }),
    }
  }
  if (
    SOURCE_GITHUB_SHORT_RE.test(source) &&
    !source.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    return { valid: true }
  }
  if (SOURCE_REPO_URL_RE.test(source) || SOURCE_SCP_GIT_RE.test(source)) {
    return { valid: true }
  }
  // 本地 marketplace 目录也走参数数组，允许已存在的绝对路径。
  if (path.isAbsolute(source)) {
    try {
      if (fs.statSync(source).isDirectory()) return { valid: true }
    } catch {
      /* fallthrough */
    }
  }
  return { valid: false, error: t('service.plugin.sourceInvalid') }
}

// ==================== CLI 执行引擎 ====================

// 查找 claude 可执行文件
const resolveClaudePath = () => {
  // 尝试常见路径
  const candidates = [
    path.join(HOME(), '.local', 'bin', 'claude'),
    path.join(HOME(), '.npm-global', 'bin', 'claude'),
    '/usr/local/bin/claude',
    '/usr/bin/claude',
  ]
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(HOME(), 'AppData', 'Roaming')
    candidates.unshift(
      path.join(appData, 'npm', 'claude.exe'),
      path.join(appData, 'npm', 'claude.cmd'),
    )
  }
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p
    } catch { /* ignore */ }
  }
  // 尝试从 PATH 中查找（execFile 不经过 shell）
  try {
    const which = process.platform === 'win32'
      ? execFileSync('where', ['claude'], {
          encoding: 'utf-8',
          timeout: 5000,
          windowsHide: true,
        }).trim().split(/\r?\n/)[0]
      : execFileSync('which', ['claude'], {
          encoding: 'utf-8',
          timeout: 5000,
        }).trim()
    if (which) return which
  } catch { /* ignore */ }
  return 'claude' // fallback
}

// npm 生成的 .cmd/.ps1 交给 execFile 会 EINVAL；优先还原成 node + cli.js。
const resolveClaudeInvocation = () => {
  const bin = resolveClaudePath()
  if (process.platform === 'win32' && /\.(cmd|bat|ps1)$/i.test(bin)) {
    const basedir = path.dirname(bin)
    const cliPath = path.join(
      basedir,
      'node_modules',
      '@anthropic-ai',
      'claude-code',
      'cli.js',
    )
    if (fs.existsSync(cliPath)) {
      const localNode = path.join(basedir, 'node.exe')
      return {
        command: fs.existsSync(localNode)
          ? localNode
          : process.versions.electron
            ? 'node'
            : process.execPath,
        prefix: [cliPath],
      }
    }
  }
  return { command: bin, prefix: [] }
}

const runPluginCommand = (args, cwd) => {
  const safeArgs = (Array.isArray(args) ? args : []).map((arg) => String(arg))
  const invocation = resolveClaudeInvocation()
  const logLine = [invocation.command, ...invocation.prefix, 'plugin', ...safeArgs].join(' ')

  // 构建环境变量：移除 CLAUDECODE 避免嵌套问题
  const env = { ...process.env }
  delete env.CLAUDECODE

  const options = {
    encoding: 'utf-8',
    timeout: PLUGIN_CMD_TIMEOUT,
    env,
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
  }
  if (cwd && fs.existsSync(cwd)) {
    options.cwd = cwd
  }

  console.log(`[plugins] 执行: ${logLine}`)
  try {
    const stdout = execFileSync(invocation.command, [...invocation.prefix, 'plugin', ...safeArgs], options)
    return { success: true, stdout: stdout.trim(), stderr: '' }
  } catch (error) {
    const stderr = error.stderr || error.message || ''
    const stdout = error.stdout || ''
    return { success: false, stdout: String(stdout).trim(), stderr: String(stderr).trim() }
  }
}

// ==================== Marketplace 仓库管理 ====================

const listMarketplaces = () => {
  try {
    const knownPath = KNOWN_MARKETPLACES_PATH()
    const entries = readJson(knownPath)
    if (!entries) return []

    const result = []
    for (const [name, entry] of Object.entries(entries)) {
      const manifestPath = path.join(entry.installLocation || entry.install_location || '', '.claude-plugin', 'marketplace.json')
      const manifest = readJson(manifestPath)
      const pluginCount = manifest?.plugins?.length || 0

      result.push({
        name,
        source: entry.source,
        installLocation: entry.installLocation || entry.install_location || '',
        lastUpdated: entry.lastUpdated || entry.last_updated || null,
        pluginCount,
      })
    }
    return result
  } catch (error) {
    console.error('[plugins] 列出 marketplace 失败:', error)
    return []
  }
}

const addMarketplace = (source) => {
  try {
    const validation = validateMarketplaceSource(source)
    if (!validation.valid) return { success: false, message: validation.error }

    const result = runPluginCommand(['marketplace', 'add', source])
    return { success: result.success, message: result.success ? result.stdout : result.stderr }
  } catch (error) {
    return { success: false, message: error.message || t('service.plugin.addMarketplaceFailed') }
  }
}

const removeMarketplace = (name) => {
  try {
    const validation = validatePluginName(name)
    if (!validation.valid) return { success: false, message: validation.error }

    const result = runPluginCommand(['marketplace', 'remove', name])
    return { success: result.success, message: result.success ? result.stdout : result.stderr }
  } catch (error) {
    return { success: false, message: error.message || t('service.plugin.removeMarketplaceFailed') }
  }
}

const updateMarketplace = (name) => {
  try {
    const args = name ? ['marketplace', 'update', name] : ['marketplace', 'update']
    if (name) {
      const validation = validatePluginName(name)
      if (!validation.valid) return { success: false, message: validation.error }
    }
    const result = runPluginCommand(args)
    return { success: result.success, message: result.success ? result.stdout : result.stderr }
  } catch (error) {
    return { success: false, message: error.message || t('service.plugin.updateMarketplaceFailed') }
  }
}

// ==================== Marketplace 插件浏览 ====================

const listMarketplacePlugins = () => {
  try {
    const marketplaces = listMarketplaces()
    const countsPath = path.join(PLUGINS_DIR(), 'install-counts-cache.json')
    const countsCache = readJson(countsPath)
    const countsMap = {}

    if (countsCache?.counts) {
      for (const entry of countsCache.counts) {
        countsMap[entry.plugin] = entry.uniqueInstalls || entry.unique_installs || 0
      }
    }

    const allPlugins = []
    for (const mp of marketplaces) {
      const manifestPath = path.join(mp.installLocation, '.claude-plugin', 'marketplace.json')
      const manifest = readJson(manifestPath)
      if (!manifest?.plugins) continue

      for (const plugin of manifest.plugins) {
        const countKey = `${plugin.name}@${mp.name}`
        const installCount = countsMap[countKey] || 0

        // 判断是否为本地插件 (source 以 "./" 开头)
        const source = plugin.source
        const isLocal = typeof source === 'string' && source.startsWith('./')

        let components = { skills: [], commands: [], agents: [], hooks: [], mcpServers: [], lspServers: [] }
        if (isLocal) {
          const pluginDir = path.join(mp.installLocation, source)
          components = discoverPluginComponents(pluginDir, plugin.lspServers || plugin.lsp_servers)
        }

        allPlugins.push({
          name: plugin.name,
          description: plugin.description || '',
          version: plugin.version || null,
          author: plugin.author || null,
          category: plugin.category || null,
          homepage: plugin.homepage || null,
          source: plugin.source || null,
          tags: plugin.tags || [],
          strict: plugin.strict || false,
          marketplaceName: mp.name,
          installCount,
          components,
          isLocal,
        })
      }
    }

    // 按安装次数降序排序
    allPlugins.sort((a, b) => b.installCount - a.installCount)
    return allPlugins
  } catch (error) {
    console.error('[plugins] 列出 marketplace 插件失败:', error)
    return []
  }
}

// ==================== 已安装插件 ====================

const listInstalledPlugins = () => {
  try {
    const result = runPluginCommand(['list', '--json'])
    console.log('[plugins] list --json result.success:', result.success, 'stdout.length:', result.stdout?.length)
    if (!result.success || !result.stdout) return []
    const raw = JSON.parse(result.stdout)
    console.log('[plugins] raw installed count:', raw.length)

    // claude plugin list --json 返回的字段是 id 而不是 name
    // id 格式: pluginName@marketplaceName
    return (Array.isArray(raw) ? raw : []).map(plugin => {
      const id = plugin.id || ''
      const lastAt = id.lastIndexOf('@')
      const name = lastAt > 0 ? id.slice(0, lastAt) : id
      const marketplace = lastAt > 0 ? id.slice(lastAt + 1) : plugin.marketplace || null

      return {
        name,
        description: plugin.description || '',
        version: plugin.version || null,
        scope: plugin.scope || 'user',
        enabled: plugin.enabled !== false,
        marketplace,
        pluginId: id,
        installPath: plugin.installPath || null,
        installedAt: plugin.installedAt || null,
        lastUpdated: plugin.lastUpdated || null,
      }
    })
  } catch (error) {
    console.error('[plugins] 列出已安装插件失败:', error)
    return []
  }
}

// ==================== 插件生命周期操作 ====================

// cwd 只作为子进程工作目录使用，但同样来自渲染层：必须是已存在的绝对目录，
// 拒绝相对路径、根目录和空字节，避免把 CLI 的 project/local scope 指向意外位置。
const normalizePluginCwd = (cwd) => {
  if (cwd === undefined || cwd === null || cwd === '') return ''
  if (typeof cwd !== 'string' || cwd.length > 4096 || cwd !== cwd.trim() || cwd.includes('\0')) {
    return null
  }
  if (!path.isAbsolute(cwd)) return null
  const resolved = path.resolve(cwd)
  if (path.dirname(resolved) === resolved) return null
  try {
    if (!fs.statSync(resolved).isDirectory()) return null
  } catch {
    return null
  }
  return resolved
}

const pluginLifecycleOp = (verb, name, scope, cwd) => {
  try {
    const nameValidation = validatePluginName(name)
    if (!nameValidation.valid) return { success: false, message: nameValidation.error }

    const scopeValidation = validateScope(scope)
    if (!scopeValidation.valid) return { success: false, message: scopeValidation.error }

    // project/local scope 需要有效 cwd
    const resolvedCwd = normalizePluginCwd(cwd)
    if ((scope === 'project' || scope === 'local') && !resolvedCwd) {
      return {
        success: false,
        message: t('service.plugin.scopeRequiresCwd', { scope }),
      }
    }

    const result = runPluginCommand([verb, name, '--scope', scope], scope === 'project' || scope === 'local' ? resolvedCwd : undefined)
    return { success: result.success, message: result.success ? result.stdout : result.stderr }
  } catch (error) {
    return {
      success: false,
      message: error.message || t('service.plugin.operationFailed', { verb }),
    }
  }
}

const installPlugin = (name, scope, cwd) => pluginLifecycleOp('install', name, scope, cwd)
const uninstallPlugin = (name, scope, cwd) => pluginLifecycleOp('uninstall', name, scope, cwd)
const enablePlugin = (name, scope, cwd) => pluginLifecycleOp('enable', name, scope, cwd)
const disablePlugin = (name, scope, cwd) => pluginLifecycleOp('disable', name, scope, cwd)
const updatePlugin = (name, scope, cwd) => pluginLifecycleOp('update', name, scope, cwd)

// ==================== 工具 ====================

const getPluginsDir = () => {
  const dir = PLUGINS_DIR()
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  return dir
}

const openPluginsDir = () => {
  const dir = getPluginsDir()
  try { window.utools.shellOpenPath(dir) } catch { /* ignore */ }
}

const getInstalledPluginComponents = (installPath, pluginName) => {
  try {
    // 渲染层路径仅作候选；最终目录必须位于 Claude 配置目录下的 plugins 内。
    const root = path.resolve(PLUGINS_DIR())
    let dir = installPath ? path.resolve(installPath) : null
    if (!dir || !fs.existsSync(dir)) {
      if (pluginName) dir = path.join(root, pluginName)
    }
    if (!dir || !fs.existsSync(dir)) return null
    const rel = path.relative(root, path.resolve(dir))
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null
    return discoverPluginComponents(dir, null)
  } catch { return null }
}

module.exports = {
  listMarketplaces,
  addMarketplace,
  removeMarketplace,
  updateMarketplace,
  listMarketplacePlugins,
  listInstalledPlugins,
  installPlugin,
  uninstallPlugin,
  enablePlugin,
  disablePlugin,
  updatePlugin,
  getPluginsDir,
  openPluginsDir,
  getInstalledPluginComponents,
  discoverPluginComponents,
  validatePluginName,
  validateScope,
  validateMarketplaceSource,
}
