// 可移植文档只同步非敏感结构。MCP env/headers、供应商与模型请求头、
// Claude 配置 extraFields 都可能含 token / 密码，统一剥离后再写入 uTools DB。
const isObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value)

const MCP_SENSITIVE_KEYS = ['env', 'headers', 'http_headers', 'httpHeaders', 'request_headers', 'requestHeaders', 'extra_headers', 'extraHeaders']

const clearMcpSecrets = (config) => {
  const next = { ...config }
  for (const key of MCP_SENSITIVE_KEYS) {
    if (next[key]) next[key] = {}
  }
  return next
}

const restoreMcpSecrets = (config, local) => {
  if (!isObject(config)) return config
  const next = { ...config }
  const prev = isObject(local) ? local : {}
  for (const key of MCP_SENSITIVE_KEYS) {
    if (prev[key] && Object.keys(next[key] || {}).length === 0) next[key] = prev[key]
  }
  return next
}

const clone = (value) =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value))

const clearSensitiveFields = (data) => {
  const next = clone(data)
  if (!isObject(next)) return next
  if (Array.isArray(next.providers)) {
    next.providers = next.providers.map((provider) => {
      if (!isObject(provider)) return provider
      return {
        ...provider,
        apiKey: '',
        headers: {},
        models: Array.isArray(provider.models)
          ? provider.models.map((model) => isObject(model) ? { ...model, extraHeaders: {} } : model)
          : provider.models,
      }
    })
  }
  if (isObject(next.mcpServers)) {
    const servers = {}
    for (const [name, config] of Object.entries(next.mcpServers)) {
      if (!isObject(config)) {
        servers[name] = config
        continue
      }
      servers[name] = clearMcpSecrets(config)
    }
    next.mcpServers = servers
  }
  if (isObject(next.data) && isObject(next.data.mcpServers)) {
    const servers = {}
    for (const [name, config] of Object.entries(next.data.mcpServers)) {
      if (!isObject(config)) {
        servers[name] = config
        continue
      }
      servers[name] = clearMcpSecrets(config)
    }
    next.data.mcpServers = servers
  }
  if (isObject(next.data) && Array.isArray(next.data.providers)) {
    next.data.providers = next.data.providers.map((provider) =>
      isObject(provider)
        ? {
            ...provider,
            apiKey: '',
            headers: {},
            models: Array.isArray(provider.models)
              ? provider.models.map((model) => isObject(model) ? { ...model, extraHeaders: {} } : model)
              : provider.models,
          }
        : provider
    )
  }
  if (isObject(next.data) && Array.isArray(next.data.extraFields)) {
    next.data.extraFields = []
  }
  if (typeof next._id === 'string' && next._id.startsWith('ccconfig_config_') && next.key !== undefined) {
    next.key = ''
  }
  if (Array.isArray(next.extraFields)) next.extraFields = []
  if (Array.isArray(next.order)) next.order = []
  if (Array.isArray(next.data?.order)) next.data.order = []
  return next
}

// 云端旧档缺少敏感字段时，不能为空值覆盖本机库里的真实配置。
const mergeLocalSensitive = (incoming, local) => {
  const next = clone(incoming)
  if (!isObject(next)) return next
  const prev = isObject(local) ? local : {}
  if (Array.isArray(next.providers)) {
    const localProviders = Array.isArray(prev.providers) ? prev.providers : []
    next.providers = next.providers.map((provider) => {
      if (!isObject(provider)) return provider
      const current = localProviders.find((item) => item && item.name === provider.name)
      const headers = Object.keys(provider.headers || {}).length
        ? provider.headers
        : (current && current.headers) || {}
      const models = Array.isArray(provider.models)
        ? provider.models.map((model, index) => {
            if (!isObject(model)) return model
            const localModel = Array.isArray(current?.models) ? current.models[index] : null
            const extraHeaders = Object.keys(model.extraHeaders || {}).length
              ? model.extraHeaders
              : (localModel && localModel.extraHeaders) || {}
            return { ...model, extraHeaders }
          })
        : provider.models
      const apiKey = provider.apiKey
        ? provider.apiKey
        : (current && current.apiKey) || ''
      return { ...provider, apiKey, headers, models }
    })
  }
  if (isObject(next.mcpServers)) {
    const localServers = isObject(prev.mcpServers) ? prev.mcpServers : {}
    const servers = {}
    for (const [name, config] of Object.entries(next.mcpServers)) {
      const current = isObject(localServers[name]) ? localServers[name] : {}
      servers[name] = restoreMcpSecrets(config, current)
    }
    next.mcpServers = servers
  }
  if (isObject(next.data) && isObject(next.data.mcpServers)) {
    const localServers = isObject(prev.data?.mcpServers) ? prev.data.mcpServers : {}
    const servers = {}
    for (const [name, config] of Object.entries(next.data.mcpServers)) {
      const current = isObject(localServers[name]) ? localServers[name] : {}
      servers[name] = restoreMcpSecrets(config, current)
    }
    next.data.mcpServers = servers
  }
  if (isObject(next.data) && Array.isArray(next.data.providers)) {
    const localProviders = Array.isArray(prev.data?.providers) ? prev.data.providers : []
    next.data.providers = next.data.providers.map((provider) => {
      if (!isObject(provider)) return provider
      const current = localProviders.find((item) => item && item.name === provider.name)
      const headers = Object.keys(provider.headers || {}).length
        ? provider.headers
        : (current && current.headers) || {}
      const models = Array.isArray(provider.models)
        ? provider.models.map((model, index) => {
            if (!isObject(model)) return model
            const localModel = Array.isArray(current?.models) ? current.models[index] : null
            const extraHeaders = Object.keys(model.extraHeaders || {}).length
              ? model.extraHeaders
              : (localModel && localModel.extraHeaders) || {}
            return { ...model, extraHeaders }
          })
        : provider.models
      const apiKey = provider.apiKey
        ? provider.apiKey
        : (current && current.apiKey) || ''
      return { ...provider, apiKey, headers, models }
    })
  }
  if (isObject(next.data) && Array.isArray(next.data.extraFields) && next.data.extraFields.length === 0 && Array.isArray(prev.data?.extraFields)) {
    next.data.extraFields = prev.data.extraFields
  }
  if (typeof next._id === 'string' && next._id.startsWith('ccconfig_config_') && next.key === '' && typeof prev.key === 'string') {
    next.key = prev.key
  }
  if (Array.isArray(next.extraFields) && next.extraFields.length === 0 && Array.isArray(prev.extraFields)) {
    next.extraFields = prev.extraFields
  }
  if (Array.isArray(next.order) && next.order.length === 0 && Array.isArray(prev.order)) {
    next.order = prev.order
  }
  if (isObject(next.data) && Array.isArray(next.data.order) && next.data.order.length === 0 && Array.isArray(prev.data?.order)) {
    next.data.order = prev.data.order
  }
  return next
}

module.exports = { clearSensitiveFields, mergeLocalSensitive }
