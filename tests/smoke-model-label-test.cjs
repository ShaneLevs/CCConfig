// 模型行文案守卫：纯函数规则 + ModelLabel 组件结构 + 各页面采用率。
// 目的：新增 Agent 页或改回手写「模型 ID 主」的写法时，测试必须失败。
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert')
const { pathToFileURL } = require('node:url')

const ROOT = path.join(__dirname, '..')
const SRC = path.join(ROOT, 'src')
const COMPONENT_PATH = path.join(SRC, 'components/ModelLabel.vue')

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

// 递归收集 src 下的 *.vue
const walkVue = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walkVue(p, out)
    else if (entry.name.endsWith('.vue')) out.push(p)
  }
  return out
}

// 模板里遍历模型集合的行（单变量 m / model）：v-for="m in p.models"、v-for="m in providerModels(p.name)"…
// 只认模型配置集合（.models / models[ / providerModels(...)），使用统计里的 displayedModelStats 不是模型列表。
const isModelLoop = (source) => {
  for (const match of source.matchAll(/v-for="(?:m|model) in ([^"]+)"/g)) {
    const expr = match[1]
    if (/(?:^|[.\s])models\b/.test(expr) || /providerModels\s*\(/.test(expr)) return true
  }
  return false
}

// 手写的「模型名」类；只有这两个不是模型列表行：
// common-test-model-name 是连接测试弹窗的行，omp-role-model-name 是角色卡片的标签。
const HANDWRITTEN_NAME_RE = /(?:^|-)model(?:-tag)?-name$/
const HANDWRITTEN_NAME_EXEMPT = new Set(['common-test-model-name', 'omp-role-model-name', 'model-name'])

;(async () => {
  const { modelLabel, presetDisplayName } = await import(
    pathToFileURL(path.join(SRC, 'utils/modelLabel.js')).href
  )

  const results = []
  const check = (name, fn) => {
    try {
      fn()
      results.push(['PASS', name])
    } catch (e) {
      results.push(['FAIL', name + ' — ' + e.message])
    }
  }

  // ===== 1. 纯函数 =====
  check('名称 ≠ ID：主显示名、次 ID', () => {
    const label = modelLabel({ id: 'deepseek/deepseek-v4.1-flash-fast', name: 'DeepSeek V4.1 Flash Fast (latest)' })
    assert.strictEqual(label.primary, 'DeepSeek V4.1 Flash Fast (latest)')
    assert.deepStrictEqual(label.secondary, ['deepseek/deepseek-v4.1-flash-fast'])
    assert.strictEqual(label.title, 'DeepSeek V4.1 Flash Fast (latest)\ndeepseek/deepseek-v4.1-flash-fast')
  })

  check('名称 = ID：只出现一段', () => {
    const label = modelLabel({ id: 'glm-5.3-flash', name: 'glm-5.3-flash' })
    assert.strictEqual(label.primary, 'glm-5.3-flash')
    assert.deepStrictEqual(label.secondary, [])
    assert.strictEqual(label.title, 'glm-5.3-flash')
  })

  check('无名称且不反查：主 = ID、次为空', () => {
    const label = modelLabel({ modelId: 'deepseek-v4-pro' }, { idField: 'modelId' })
    assert.deepStrictEqual(label, { primary: 'deepseek-v4-pro', secondary: [], title: 'deepseek-v4-pro' })
  })

  check('presetFallback 只在 exact / alias 命中时回填', () => {
    assert.strictEqual(presetDisplayName('deepseek-flash'), 'DeepSeek V4.1 Flash') // alias
    assert.strictEqual(presetDisplayName('glm-5.3-flash'), 'GLM-5.3-Flash') // exact
    const exact = modelLabel({ modelId: 'glm-5.3-flash' }, { idField: 'modelId', presetFallback: true })
    assert.strictEqual(exact.primary, 'GLM-5.3-Flash')
    assert.deepStrictEqual(exact.secondary, ['glm-5.3-flash'])
    const alias = modelLabel({ modelId: 'deepseek-flash' }, { idField: 'modelId', presetFallback: true })
    assert.strictEqual(alias.primary, 'DeepSeek V4.1 Flash')
    assert.deepStrictEqual(alias.secondary, ['deepseek-flash'])
  })

  check('presetFallback 丢弃 token 命中（workbuddy/hy4flash-free 不会被认成 Hy4 flash）', () => {
    assert.strictEqual(presetDisplayName('workbuddy/hy4flash-free'), '')
    const label = modelLabel({ modelId: 'workbuddy/hy4flash-free' }, { idField: 'modelId', presetFallback: true })
    assert.strictEqual(label.primary, 'workbuddy/hy4flash-free')
    assert.deepStrictEqual(label.secondary, [])
  })

  check('extraIdFields 保持传入顺序、去掉与主信息相同的值', () => {
    const label = modelLabel(
      { key: 'router', model: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
      { idField: 'key', nameField: 'name', extraIdFields: ['model', 'key', 'model'] },
    )
    assert.strictEqual(label.primary, 'DeepSeek V4 Pro')
    assert.deepStrictEqual(label.secondary, ['router', 'deepseek-v4-pro'])
    const same = modelLabel(
      { key: 'router', model: 'router', name: 'router' },
      { idField: 'key', nameField: 'name', extraIdFields: ['model'] },
    )
    assert.deepStrictEqual(same.secondary, [])
  })

  check('id 为空时整行不渲染', () => {
    assert.deepStrictEqual(modelLabel(null), { primary: '', secondary: [], title: '' })
    assert.deepStrictEqual(modelLabel({ id: '   ' }), { primary: '', secondary: [], title: '' })
  })

  // ===== 2. 组件结构 =====
  const component = fs.readFileSync(COMPONENT_PATH, 'utf8')
  const vueFiles = walkVue(SRC)

  check('ModelLabel：主信息在次信息之前', () => {
    const template = component.slice(component.indexOf('<template>'), component.indexOf('</template>'))
    const primaryAt = template.indexOf('model-label-primary')
    const secondaryAt = template.indexOf('model-label-secondary')
    assert.ok(primaryAt >= 0, '模板里没有 model-label-primary')
    assert.ok(secondaryAt > primaryAt, '次信息必须排在主信息之后')
  })

  check('ModelLabel：主字号字面量大于次字号', () => {
    const rules = component.slice(component.indexOf('<style'))
    const base = (cls) => {
      const m = rules.match(new RegExp('\\.' + cls + '\\s*\\{([^}]*)\\}'))
      assert.ok(m, `找不到 .${cls} 规则`)
      const size = m[1].match(/font-size:\s*(\d+(?:\.\d+)?)px/)
      assert.ok(size, `.${cls} 没有字号`)
      return Number(size[1])
    }
    const primary = base('model-label-primary')
    const secondary = base('model-label-secondary')
    assert.ok(primary > secondary, `主字号 ${primary}px 必须大于次字号 ${secondary}px`)
    const tagPrimary = rules.match(/\.model-label--tag \.model-label-primary\s*\{\s*font-size:\s*(\d+(?:\.\d+)?)px/)
    assert.ok(tagPrimary, 'tag 变体没有主字号')
    assert.ok(Number(tagPrimary[1]) > secondary, `tag 主字号 ${tagPrimary[1]}px 必须大于次字号 ${secondary}px`)
  })

  check('ModelLabel：不写死色值，用 TDesign token', () => {
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(component), '组件里出现了 hex 色值')
    assert.ok(!/\brgba?\(/.test(component), '组件里出现了 rgb()/rgba() 色值')
    assert.ok(component.includes('var(--td-text-color-primary)'), '主信息没用 --td-text-color-primary')
    assert.ok(component.includes('var(--td-text-color-placeholder)'), '次信息没用 --td-text-color-placeholder')
  })

  check('ModelLabel：次信息不参与收缩，且带等宽字体', () => {
    const rules = component.slice(component.indexOf('<style'))
    const m = rules.match(/\.model-label-secondary\s*\{([^}]*)\}/)
    assert.ok(m, '找不到 .model-label-secondary')
    assert.ok(/flex:\s*0 0 auto/.test(m[1]), '次信息必须 flex: 0 0 auto，避免被主信息挤成零宽')
    assert.ok(/monospace/.test(m[1]), '次信息必须用等宽字体')
  })

  // 主信息不得一边可收缩、一边用省略号：那会重现「最需要认出的名字先消失」。
  // 规则块解析：取某个选择器的声明体（允许选择器出现在组合列表中）。
  const ruleBody = (selector) => {
    const rules = component.slice(component.indexOf('<style'))
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const m = rules.match(new RegExp('(?:^|\\n)\\s*' + escaped + '\\s*\\{([^}]*)\\}'))
    return m ? m[1] : null
  }

  check('ModelLabel：主信息不同时具备「可收缩」与「省略号」', () => {
    // 组件自身与任何页面样式覆盖都算：只要某个 .model-label-primary 规则块
    // 同时可收缩（flex-shrink > 0）和带省略号，就是「主信息先让位」的旧写法回来了。
    const offenders = []
    for (const file of vueFiles) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/')
      const source = fs.readFileSync(file, 'utf8')
      for (const match of source.matchAll(/\.model-label-primary[^{]*\{([^}]*)\}/g)) {
        const body = match[1]
        const shrinkable =
          /flex:\s*\d+\s+[1-9]/.test(body) || /flex-shrink:\s*[1-9]/.test(body)
        const ellipsis = /text-overflow:\s*ellipsis/.test(body)
        if (shrinkable && ellipsis) offenders.push(rel)
      }
    }
    assert.deepStrictEqual([...new Set(offenders)], [], '主信息不能既 flex-shrink>0 又 text-overflow: ellipsis')
    assert.ok(!/min-width:\s*2\.5em/.test(component), '主信息不应再用 min-width: 2.5em 的「保底显字」补丁')
  })

  check('ModelLabel：row 变体允许换行，tag 变体不允许', () => {
    const base = ruleBody('.model-label')
    assert.ok(base, '找不到 .model-label 规则')
    assert.ok(/flex-wrap:\s*wrap/.test(base), 'row 变体必须 flex-wrap: wrap（次信息放不下时整体换行）')
    assert.ok(/row-gap:\s*1px/.test(base), 'row 变体换行后需要 row-gap: 1px')
    const tag = ruleBody('.model-label--tag')
    assert.ok(tag, '找不到 .model-label--tag 规则')
    assert.ok(/flex-wrap:\s*nowrap/.test(tag), 'tag 变体必须 flex-wrap: nowrap（chip 不许换行）')
    // chip 里由次信息让位：可收缩 + min-width: 0
    const tagSecondary = ruleBody('.model-label--tag .model-label-secondary')
    assert.ok(tagSecondary, '找不到 tag 变体的次信息规则')
    assert.ok(/flex:\s*0\s+1\s+auto/.test(tagSecondary), 'tag 次信息必须 flex: 0 1 auto')
    assert.ok(/min-width:\s*0/.test(tagSecondary), 'tag 次信息必须 min-width: 0')
  })

  // ===== 3. 采用率 =====

  check('所有模型列表页都 import 了 ModelLabel', () => {
    const missing = []
    for (const file of vueFiles) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/')
      if (rel === 'src/components/ModelLabel.vue') continue
      const source = fs.readFileSync(file, 'utf8')
      if (!isModelLoop(source)) continue
      if (!/import\s+ModelLabel\s+from\s+["'][^"']*components\/ModelLabel\.vue["']/.test(source)) {
        missing.push(rel)
      }
    }
    assert.deepStrictEqual(missing, [], '以下页面遍历了模型却没 import ModelLabel：' + missing.join(', '))
  })

  check('所有模型列表页都真的渲染了 ModelLabel', () => {
    const missing = []
    for (const file of vueFiles) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/')
      if (rel === 'src/components/ModelLabel.vue') continue
      const source = fs.readFileSync(file, 'utf8')
      if (!isModelLoop(source)) continue
      if (!/<ModelLabel\b/.test(source)) missing.push(rel)
    }
    assert.deepStrictEqual(missing, [], '以下页面遍历了模型却没用 <ModelLabel> 渲染：' + missing.join(', '))
  })

  check('没有页面再手写「模型名 + ID」类', () => {
    const violations = []
    for (const file of vueFiles) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/')
      if (rel === 'src/components/ModelLabel.vue') continue
      const source = fs.readFileSync(file, 'utf8')
      for (const match of source.matchAll(/class="([^"]+)"/g)) {
        for (const cls of match[1].split(/\s+/).filter(Boolean)) {
          if (!HANDWRITTEN_NAME_RE.test(cls)) continue
          if (HANDWRITTEN_NAME_EXEMPT.has(cls)) continue
          violations.push(`${rel}: ${cls}`)
        }
      }
    }
    assert.deepStrictEqual(violations, [], '以下手写模型名类应改用 ModelLabel：' + violations.join(', '))
  })

  check('ModelLabel 已被至少 12 个页面使用', () => {
    const users = vueFiles.filter((file) => {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/')
      if (rel === 'src/components/ModelLabel.vue') return false
      return fs.readFileSync(file, 'utf8').includes('<ModelLabel')
    })
    assert.ok(users.length >= 12, `只有 ${users.length} 个页面用了 ModelLabel`)
  })

  let failed = 0
  for (const [status, name] of results) {
    console.log(`${status === 'PASS' ? '✓' : '✗'} ${name}`)
    if (status === 'FAIL') failed += 1
  }
  console.log(`\n通过 ${results.length - failed}/${results.length}`)
  if (failed) process.exit(1)
})()
