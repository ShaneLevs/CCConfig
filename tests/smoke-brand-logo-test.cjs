// 品牌图标冒烟测试：锁住「生成产物真的能画出像素」这件事。
// 只读已提交的 src/data/modelBrands.json，不渲染、不联网。
//
// 背景（实测）：
//   A. 上游把颜色写在根 <svg fill="currentColor"> 上，旧 sanitizeSvg 只保留 <svg> 内部，
//      根填色被丢；BrandMark 外层写死 fill="none"，于是 85/163 个图标 0 墨迹。
//   B. 旧清洗正则对整段 body 删 width/height，把 <rect> 的几何删成了零面积（14 个图标）。
// 修复后约定：body 是「自包含的组」——<g fill="currentColor"> 或 <g fill="none" stroke="currentColor">，
// 组自己的填色负责最终颜色，不再依赖外层 svg 的 fill 继承。
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert')
const { pathToFileURL } = require('node:url')

const ROOT = path.join(__dirname, '..')
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'))
const brandData = readJson('src/data/modelBrands.json')
const presetData = readJson('src/data/modelPresets.json')

const GROUP = /^<g ([^>]*)>/
const PRIMITIVE = /<(path|rect|circle|ellipse|polygon|polyline|line)\b/
const attrsOf = (body) => (body.match(GROUP) || [])[1] || ''
const attrValue = (attrs, name) => (attrs.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`)) || [])[1]

const logos = brandData.logos || {}
const logoKeys = Object.keys(logos)

const results = []
const check = (name, fn) => {
  try {
    fn()
    results.push(['PASS', name])
  } catch (e) {
    results.push(['FAIL', `${name} — ${e.message}`])
  }
}

check('logo 表非空且形状正确', () => {
  assert.ok(logoKeys.length >= 150, `图标数量异常：${logoKeys.length}`)
  for (const key of logoKeys) {
    const logo = logos[key]
    assert.ok(logo && typeof logo.body === 'string', `${key} 缺少 body`)
    assert.ok(logo.viewBox && /\S/.test(logo.viewBox), `${key} 缺少 viewBox`)
  }
})

check('1. body 是带填色的自包含组', () => {
  for (const key of logoKeys) {
    const body = logos[key].body
    const attrs = attrsOf(body)
    assert.ok(attrs, `${key} 的 body 不以 <g 开头：${body.slice(0, 60)}`)
    const fill = attrValue(attrs, 'fill')
    assert.ok(
      fill === 'currentColor' || fill === 'none',
      `${key} 的组填色是 ${JSON.stringify(fill)}，只允许 currentColor / none`,
    )
  }
})

check('2. 组 fill="none" 时必须自带描边色', () => {
  for (const key of logoKeys) {
    const body = logos[key].body
    if (attrValue(attrsOf(body), 'fill') !== 'none') continue
    assert.ok(
      /stroke\s*=\s*"currentColor"/.test(body),
      `${key} 的组是 fill="none"，但 body 里没有 stroke="currentColor"，必然不可见`,
    )
  }
})

check('3. 图元几何属性完整（旧正则的精确指纹）', () => {
  for (const key of logoKeys) {
    const body = logos[key].body
    for (const m of body.matchAll(/<rect\b([^>]*)>/g)) {
      assert.ok(/\bwidth\s*=/.test(m[1]), `${key} 有缺 width 的 <rect>：${m[0].slice(0, 120)}`)
      assert.ok(/\bheight\s*=/.test(m[1]), `${key} 有缺 height 的 <rect>：${m[0].slice(0, 120)}`)
    }
    for (const m of body.matchAll(/<circle\b([^>]*)>/g)) {
      assert.ok(/\br\s*=/.test(m[1]), `${key} 有缺 r 的 <circle>：${m[0].slice(0, 120)}`)
    }
    for (const m of body.matchAll(/<ellipse\b([^>]*)>/g)) {
      assert.ok(/\brx\s*=/.test(m[1]), `${key} 有缺 rx 的 <ellipse>：${m[0].slice(0, 120)}`)
      assert.ok(/\bry\s*=/.test(m[1]), `${key} 有缺 ry 的 <ellipse>：${m[0].slice(0, 120)}`)
    }
  }
})

check('4. 没有空 clipPath（整块图形会被裁掉）', () => {
  for (const key of logoKeys) {
    const body = logos[key].body
    assert.ok(!/<clipPath\b[^>]*>\s*<\/clipPath>/i.test(body), `${key} 有空 <clipPath></clipPath>`)
    assert.ok(!/<clipPath\b[^>]*\/>/i.test(body), `${key} 有自闭合 <clipPath/>`)
  }
})

check('5. 每个 body 至少有一个可绘制图元', () => {
  for (const key of logoKeys) {
    assert.ok(PRIMITIVE.test(logos[key].body), `${key} 的 body 里没有任何可绘制图元`)
  }
})

;(async () => {
  const { createBrandResolver } = await import(pathToFileURL(path.join(ROOT, 'src/utils/brandMatch.js')).href)
  const { createModelPresetMatcher } = await import(
    pathToFileURL(path.join(ROOT, 'src/utils/modelPresetMatch.js')).href
  )
  const resolver = createBrandResolver(brandData)
  const find = createModelPresetMatcher(presetData.models)
  const brandOf = (modelId) => {
    const result = find(modelId)
    return result && !result.ambiguous ? resolver.brandOfPreset(result.preset) : null
  }

  check('6. 代表性品牌解析与组填色', () => {
    const expect = (label, brand, name) => {
      assert.ok(brand, `${label} 没有解析出品牌`)
      assert.strictEqual(brand.name, name, `${label} 解析成了 ${brand.name}，期望 ${name}`)
      assert.ok(brand.mark && brand.mark.body, `${label} 没有图标`)
      assert.strictEqual(
        attrValue(attrsOf(brand.mark.body), 'fill'),
        'currentColor',
        `${label} 的组填色不是 currentColor`,
      )
    }
    expect('providerBrand(deepseek官方)', resolver.brandOfProvider('deepseek官方'), 'DeepSeek')
    expect('providerBrand(Agnes)', resolver.brandOfProvider('Agnes', 'https://agnes.ai'), 'Agnes AI')
    expect(
      'providerBrand(command code)',
      resolver.brandOfProvider('command code', 'https://commandcode.ai'),
      'CommandCode',
    )
    expect('modelBrandById(deepseek-v4-pro)', brandOf('deepseek-v4-pro'), 'DeepSeek')
    expect('modelBrandById(glm-5.3-flash)', brandOf('glm-5.3-flash'), 'Zhipu AI')
  })

  let failed = 0
  for (const [status, name] of results) {
    if (status === 'PASS') {
      console.log(`  ✓ ${name}`)
    } else {
      failed += 1
      console.error(`  ✗ ${name}`)
    }
  }
  console.log(`\n品牌图标：通过 ${results.length - failed}/${results.length}`)
  process.exit(failed ? 1 : 0)
})()
