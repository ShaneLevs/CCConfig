// 模型预设匹配冒烟测试：验证 ID 归一化、别名、日期/供应商前后缀、上下文提示和最长匹配。
// 断言尽量不写死具体版本号（预设表由 npm run models:update 定期重建），
// 只锁定匹配规则本身；需要具体模型的地方从预设表里现取。
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert')
const { pathToFileURL } = require('node:url')

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'))
const data = readJson('src/data/modelPresets.json')
const brandData = readJson('src/data/modelBrands.json')

// 取某系列最新（releaseDate 最大）的一条，用于替代写死版本号
const newestOf = (predicate) =>
  data.models
    .filter(predicate)
    .sort((a, b) => String(b.releaseDate || '').localeCompare(String(a.releaseDate || '')))[0]

;(async () => {
  const { createModelPresetMatcher, getPresetValues, tokenizeModelId } = await import(
    pathToFileURL(path.join(__dirname, '..', 'src/utils/modelPresetMatch.js')).href
  )
  const { createBrandResolver } = await import(
    pathToFileURL(path.join(__dirname, '..', 'src/utils/brandMatch.js')).href
  )
  const find = createModelPresetMatcher(data.models)
  const results = []
  const check = (name, fn) => {
    try {
      fn()
      results.push(['PASS', name])
    } catch (e) {
      results.push(['FAIL', name + ' — ' + e.message])
    }
  }

  check('tokenize：点号、下划线、连字符等价', () => {
    assert.deepStrictEqual(tokenizeModelId('claude-sonnet-4.5'), tokenizeModelId('claude-sonnet-4-5'))
    assert.deepStrictEqual(tokenizeModelId('claude_sonnet-4_5'), tokenizeModelId('claude-sonnet-4-5'))
    assert.deepStrictEqual(tokenizeModelId('gpt-5.4-mini'), ['gpt', '5', '4', 'mini'])
  })

  check('预设表结构完整', () => {
    assert.ok(data.models.length > 300, `预设数量偏少：${data.models.length}`)
    for (const model of data.models) {
      assert.ok(model.id, '缺少 id')
      assert.ok(model.lab, `${model.id} 缺少 lab`)
      assert.ok(model.name, `${model.id} 缺少 name`)
      assert.ok(model.aliases === undefined || Array.isArray(model.aliases), `${model.id} 的 aliases 不是数组`)
      assert.ok(model.cost === undefined || model.free || model.cost.input + model.cost.output > 0,
        `${model.id} 有 cost 但不是 free，价格却是 0`)
    }
  })

  check('全部预设 ID 和别名都能精确匹配自己', () => {
    for (const model of data.models) {
      for (const key of [model.id, ...(model.aliases || [])]) {
        const result = find(key)
        assert.ok(result, `没有匹配：${key}`)
        assert.strictEqual(result.preset.id, model.id, `${key} 匹配到了 ${result.preset.id}`)
      }
    }
  })

  check('别名唯一：不会被别的模型抢走', () => {
    const owner = new Map()
    for (const model of data.models) {
      for (const alias of model.aliases || []) {
        const lower = alias.toLowerCase()
        assert.ok(!owner.has(lower), `别名 ${alias} 同时属于 ${owner.get(lower)} 与 ${model.id}`)
        owner.set(lower, model.id)
      }
    }
  })

  check('模型家族短名匹配到该系列最新模型', () => {
    const glm = find('glm')
    assert.ok(glm, 'glm 没有匹配')
    assert.strictEqual(glm.preset.family, 'glm')
    const deepseekFlash = find('deepseek-flash')
    assert.ok(deepseekFlash, 'deepseek-flash 没有匹配')
    assert.strictEqual(deepseekFlash.preset.family, 'deepseek-flash')
    // 短名与「同系列最新」保持一致：重新生成预设表后不用改测试
    const newest = newestOf(
      (m) => m.family === 'deepseek-flash' && !m.id.endsWith('-free') && !/-\d{4}$/.test(m.id),
    )
    assert.strictEqual(deepseekFlash.preset.id, newest.id)
  })

  check('日期后缀匹配基础模型', () => {
    const sonnet = newestOf((m) => m.id.startsWith('claude-sonnet-4-5'))
    assert.ok(sonnet, '预设表里没有 claude-sonnet-4-5')
    const result = find(`${sonnet.id}-20250929`)
    assert.ok(result, '带日期后缀的 ID 没有匹配')
    assert.strictEqual(result.preset.id, sonnet.id)
  })

  check('供应商前缀 / 云厂商前缀匹配', () => {
    const sonnet = newestOf((m) => m.id.startsWith('claude-sonnet-4-5'))
    assert.strictEqual(find(`anthropic/${sonnet.id}`).preset.id, sonnet.id)
    assert.strictEqual(find(`us.anthropic.${sonnet.id}-20250929-v1:0`).preset.id, sonnet.id)
    const gpt = newestOf((m) => m.id === 'gpt-5.4')
    assert.strictEqual(find(`openai/${gpt.id}`).preset.id, gpt.id)
  })

  check('最长 token 序列优先', () => {
    const mini = newestOf((m) => m.id === 'gpt-5.4-mini')
    if (!mini) return
    assert.strictEqual(find('gpt-5.4-mini').preset.id, 'gpt-5.4-mini')
    assert.notStrictEqual(find('gpt-5.4-mini').preset.id, 'gpt-5.4')
  })

  check('未知变体不误匹配基础模型', () => {
    assert.strictEqual(find('gpt-5.4-turbo-zzz'), null)
    assert.strictEqual(find('my-private-model'), null)
    assert.strictEqual(find(''), null)
  })

  check('[1m] 上下文提示覆盖上下文窗口', () => {
    const result = find('claude-opus-4-5[1m]')
    assert.ok(result)
    assert.strictEqual(result.contextWindowOverride, 1000000)
    assert.strictEqual(getPresetValues(result.preset, result.contextWindowOverride).contextWindow, 1000000)
    assert.strictEqual(find('gpt-5.4[400k]').contextWindowOverride, 400000)
  })

  check('模糊/歧义输入不自动填充', () => {
    assert.strictEqual(find('gpt-5.4-unknown'), null)
    assert.strictEqual(find('claude-sonnet'), null)
  })

  check('预设值可直接喂给表单', () => {
    const result = find('claude-opus-5')
    const values = getPresetValues(result.preset)
    assert.ok(values.contextWindow > 0)
    assert.ok(values.maxTokens > 0)
    assert.ok(values.input.includes('image'))
    assert.ok(Array.isArray(values.reasoningEfforts))
    assert.ok(values.cost === null || typeof values.cost.input === 'number')
  })

  const brands = createBrandResolver(brandData)

  check('供应商名 / Base URL 识别品牌', () => {
    assert.strictEqual(brands.brandOfProvider('DeepSeek 官方', 'https://api.deepseek.com/anthropic')?.key, 'deepseek')
    assert.strictEqual(brands.brandOfProvider('openai', '')?.key, 'openai')
    assert.strictEqual(brands.brandOfProvider('自定义名字', 'https://api.deepseek.com')?.key, 'deepseek')
    assert.strictEqual(brands.brandOfProvider('SiliconFlow CN', '')?.key, 'siliconflow-cn')
    assert.strictEqual(brands.brandOfProvider('我的 kimi 中转', '')?.key, 'lab-moonshotai')
  })

  check('本地 / 认不出的供应商不乱配图标', () => {
    assert.strictEqual(brands.brandOfProvider('本地 magpie', 'http://127.0.0.1:3425'), null)
    assert.strictEqual(brands.brandOfProvider('随便什么', ''), null)
  })

  check('模型预设识别作者品牌', () => {
    const byId = new Map(data.models.map((m) => [m.id, m]))
    assert.strictEqual(brands.brandOfPreset(byId.get('claude-opus-5'))?.key, 'lab-anthropic')
    assert.strictEqual(brands.brandOfPreset(byId.get('gpt-5.4'))?.key, 'lab-openai')
    assert.strictEqual(brands.brandOfPreset(byId.get('glm-5.4'))?.key, 'lab-zhipuai')
    assert.ok(brands.brandOfPreset(byId.get('deepseek-v4-pro'))?.mark, 'deepseek 没有图标')
  })

  check('品牌图标是单色、无脚本的内联 SVG', () => {
    const marks = Object.entries(brands.labs)
    assert.ok(marks.length > 0, '没有 lab 数据')
    for (const [lab, entry] of marks) {
      if (!entry.logo) continue
      const mark = brands.markOf(entry.logo)
      assert.ok(mark, `${lab} 的图标没进 logos`)
      assert.ok(!/<script|<image|javascript:/i.test(mark.body), `${lab} 的图标含脚本或位图`)
      assert.ok(mark.viewBox.includes(' '), `${lab} 缺少 viewBox`)
    }
  })

  check('供应商候选都能直接填出 Base URL 与协议', () => {
    const picker = brands.pickerOptions()
    assert.ok(picker.length > 50, `供应商候选偏少：${picker.length}`)
    for (const item of picker) {
      assert.ok(item.baseUrl, `${item.id} 缺少 Base URL`)
      assert.ok(item.apiType, `${item.id} 缺少协议`)
    }
  })

  const failed = results.filter(([, status]) => status === 'FAIL')
  for (const [status, name] of results) console.log(`${status === 'PASS' ? '✓' : '✗'} ${name}`)
  if (failed.length) process.exit(1)
  console.log(`\n通过 ${results.length}/${results.length}`)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
