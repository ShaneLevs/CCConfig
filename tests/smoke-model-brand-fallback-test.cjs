// 模型行图标兜底：预设唯一命中时结论优先；未命中才看「模型 ID 是否含所属供应商自己的品牌词」。
// 这里同时守住两条红线：
//   1. 供应商词只能来自这一条记录自己的供应商，不能用全局品牌词表；
//   2. 预设命中后的结论不允许被供应商词覆盖。
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert')
const { pathToFileURL } = require('node:url')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const SOURCE = path.join(ROOT, 'src/utils/modelBrands.js')
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'))
const presetData = readJson('src/data/modelPresets.json')

const AGNES = { name: 'Agnes', baseUrl: 'https://apihub.agnes-ai.com/v1' }
const NEW_API = { name: 'New API', baseUrl: 'https://ai-route.tiansu-china.com/' }

// 「全局词表」的写法特征：遍历整张供应商 / lab 表来收集关键词。
// 只允许查询「这一个供应商」（brandOfProvider），不允许扫描品牌目录本身。
const GLOBAL_SCAN_PATTERNS = [
  // Object.keys / values / entries(MODEL_BRANDS.providers) 之类的整表枚举
  /\bObject\.(?:keys|values|entries|getOwnPropertyNames)\s*\(\s*(?:MODEL_BRANDS|brandData|brandResolver)\s*(?:\.\s*(?:providers|labs|logos))?\s*\)/,
  // for (const x of MODEL_BRANDS.providers) / for (const id in brandData.providers)
  /\bfor\s*\([^)]*\b(?:of|in)\s+(?:MODEL_BRANDS|brandData|brandResolver)\s*(?:\.\s*(?:providers|labs|logos))?/,
  // MODEL_BRANDS.providers.forEach / brandData.labs.map 之类的直接遍历
  /\b(?:MODEL_BRANDS|brandData|brandResolver)\s*\.\s*(?:providers|labs|logos)\s*\.\s*(?:forEach|map|filter|reduce|some|every|flatMap)\b/,
  // Object.entries(brandResolver.providers) 的别名写法
  /\bObject\.(?:keys|values|entries)\s*\(\s*brandResolver\.\w+\s*\)/,
]

const findGlobalScans = (source) => {
  // 注释里提到这些名字不算违规，先按行剥掉注释。
  const code = source
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n')
  return GLOBAL_SCAN_PATTERNS.flatMap((re) => [...code.matchAll(new RegExp(re.source, 'g'))].map((m) => m[0]))
}

// 参数 --guard-file <path>：只跑源码守卫，供下面的可变性证明把注入后的副本喂进来。
const guardFileArg = process.argv.indexOf('--guard-file')
if (guardFileArg !== -1) {
  const target = process.argv[guardFileArg + 1]
  const hits = findGlobalScans(fs.readFileSync(target, 'utf8'))
  if (hits.length) {
    console.error(`全局品牌词表写法：${hits.join(' | ')}`)
    process.exit(1)
  }
  process.exit(0)
}

const results = []
const check = (name, fn) => {
  try {
    fn()
    results.push(['PASS', name])
  } catch (e) {
    results.push(['FAIL', `${name} — ${e.message}`])
  }
}

;(async () => {
  const { modelBrandFor, modelBrandById } = await import(pathToFileURL(SOURCE).href)
  const keyOf = (id, provider) => {
    const brand = modelBrandFor(id, provider)
    return brand ? brand.key : null
  }

  check('预设优先：deepseek-flash + Agnes 供应商仍归 DeepSeek', () => {
    const brand = modelBrandFor('deepseek-flash', AGNES)
    assert.ok(brand, 'deepseek-flash 没有解析出品牌')
    assert.strictEqual(brand.key, 'lab-deepseek', `解析成了 ${brand.key}`)
    assert.strictEqual(brand.name, 'DeepSeek')
  })

  check('供应商继承：agnes-3.0-flash 预设未命中，继承 Agnes', () => {
    for (const id of ['agnes-3.0-flash', 'agnes-4.0']) {
      const brand = modelBrandFor(id, AGNES)
      assert.ok(brand, `${id} 没有解析出品牌`)
      assert.strictEqual(brand.key, 'agnes', `${id} 解析成了 ${brand.key}`)
      assert.ok(brand.mark && brand.mark.body, `${id} 的 Agnes 品牌没有图标`)
    }
    // 只有 Base URL 时靠域名段 agnes 命中；不传 provider 时保持旧行为（空）
    assert.strictEqual(keyOf('agnes-3.0-flash', { baseUrl: AGNES.baseUrl }), 'agnes')
    assert.strictEqual(modelBrandById('agnes-3.0-flash'), null)
    assert.strictEqual(keyOf('agnes-3.0-flash', { name: 'command code', baseUrl: 'https://commandcode.ai' }), null)
  })

  check('关键词只来自自己的供应商：longcat-2.5 + New API 仍归 meituan', () => {
    const brand = modelBrandFor('longcat-2.5', NEW_API)
    assert.ok(brand, 'longcat-2.5 没有解析出品牌')
    assert.strictEqual(brand.key, 'lab-meituan', `解析成了 ${brand.key}`)
    // 该 lab 没有图标，所以最终不显示图标；归属判定仍是 meituan
    assert.ok(!(brand.mark && brand.mark.body), 'meituan 本应没有图标')
  })

  check('反例：被全局词表误伤的模型仍用预设结论', () => {
    const expected = {
      'mistral-nemotron': 'lab-nvidia',
      'phi-4-multimodal-instruct': 'lab-microsoft',
      'gemini-4-neon': 'lab-google',
    }
    for (const [id, key] of Object.entries(expected)) {
      assert.strictEqual(keyOf(id, NEW_API), key, `${id} 被供应商词覆盖了`)
    }
  })

  check('零回归：676 条预设新旧路径逐条一致', () => {
    let mismatched = 0
    const samples = []
    for (const model of presetData.models) {
      const before = JSON.stringify(modelBrandById(model.id))
      const after = JSON.stringify(modelBrandFor(model.id, AGNES))
      if (before !== after) {
        mismatched += 1
        if (samples.length < 5) samples.push(model.id)
      }
    }
    assert.strictEqual(mismatched, 0, `${mismatched} 条不一致：${samples.join(', ')}`)
    assert.ok(presetData.models.length >= 600, `预设数量异常：${presetData.models.length}`)
    console.log(`    预设 ${presetData.models.length} 条，不一致 0 条`)
  })

  check('缓存按 ID + 供应商隔离', () => {
    assert.strictEqual(keyOf('agnes-3.0-flash', AGNES), 'agnes')
    assert.strictEqual(keyOf('agnes-3.0-flash', { name: 'command code', baseUrl: 'https://commandcode.ai' }), null)
    assert.strictEqual(keyOf('agnes-3.0-flash', AGNES), 'agnes')
  })

  check('源码守卫：没有遍历整张品牌表的全局词表', () => {
    const hits = findGlobalScans(fs.readFileSync(SOURCE, 'utf8'))
    assert.deepStrictEqual(hits, [], `发现全局词表写法：${hits.join(' | ')}`)
  })

  check('守卫可变性：注入全局遍历后必须变红', () => {
    const tmp = path.join(require('node:os').tmpdir(), `modelBrands.global-scan.${process.pid}.js`)
    const injected = `${fs.readFileSync(SOURCE, 'utf8')}
const GLOBAL_WORDS = Object.entries(MODEL_BRANDS.providers).flatMap(([id, entry]) => [normalizeBrandName(entry.name), normalizeBrandName(id)]);\n`
    fs.writeFileSync(tmp, injected)
    try {
      // 先确认注入的内容确实被正则抓到
      assert.ok(findGlobalScans(injected).length > 0, '注入的全局遍历没有被正则识别')
      // 再让测试进程自己以守卫模式跑一次副本，必须非 0 退出
      const res = spawnSync(process.execPath, [__filename, '--guard-file', tmp], { encoding: 'utf-8' })
      assert.notStrictEqual(res.status, 0, '注入全局遍历后守卫仍然通过')
    } finally {
      fs.rmSync(tmp, { force: true })
    }
  })

  const failed = results.filter(([status]) => status === 'FAIL')
  for (const [status, name] of results) console.log(`${status === 'PASS' ? '✓' : '✗'} ${name}`)
  if (failed.length) process.exit(1)
  console.log(`\n通过 ${results.length}/${results.length}`)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
