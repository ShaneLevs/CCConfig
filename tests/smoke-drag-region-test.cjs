// 桌面版窗口拖动区静态检查：node tests/smoke-drag-region-test.cjs（仓库根目录运行）
//
// 背景（回归点）：主窗口 macOS 是 overlay 透明标题栏，窗口拖动由页面上的
// data-tauri-drag-region 承担。早期实现是一条 position:fixed + z-index:900 的
// 34px 拖动条，滚动内容时它会盖住页面顶部，把滚动到该区域的按钮、输入框点击全部
// 吞掉（表现为「往上滑之后顶部内容点不了」）。
//
// 现在改为按事件目标判定：只有直接点在标了拖动区的容器空白处才拖窗口。
// 本测试静态断言这条约束，避免把 fixed 浮层加回来：
//   1. index.vue 不再有固定定位的拖动条（.window-drag-strip / fixed 拖动层）
//   2. 拖动属性只挂在页面根、内容容器（无值）与 .header（deep）
//   3. 可点击的 TDesign 下拉触发器显式标 false
//   4. Windows 保留原生标题栏，拖动区由 ownsWindowDrag 门控
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf-8')

let passed = 0
let failed = 0
const ok = (cond, name, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${name}`) }
  else { failed++; console.error(`  ✗ ${name}${detail ? `（${detail}）` : ''}`) }
}

const src = read('src/Switch/index.vue')
const style = src.slice(src.indexOf('<style'))

console.log('1. 不再有固定定位的拖动浮层')
ok(!/class="window-drag-strip"/.test(src), '模板里没有 .window-drag-strip 元素')
ok(!/\.window-drag-strip\s*\{/.test(style), '样式里没有 .window-drag-strip 规则')
// 拖动浮层必然靠 position:fixed + 高度变量盖在内容上；只针对样式块断言，避免误伤其它 fixed 层
const dragFixed = /\.window-drag-strip[^}]*position:\s*fixed/.test(style)
ok(!dragFixed, '拖动区没有写成 position:fixed 覆盖层')

console.log('\n2. 拖动区按事件目标挂载')
ok(/<div class="page" :data-tauri-drag-region="ownsWindowDrag \? '' : null">/.test(src), '页面根标了无值拖动区')
ok(/<div class="container" :data-tauri-drag-region="ownsWindowDrag \? '' : null">/.test(src), '内容容器标了无值拖动区（只拖空白处）')
ok(/<div class="header" data-tauri-drag-region="deep">/.test(src), '标题行用 deep（内部 clickable 元素自动阻断），各平台行为不变')

console.log('\n3. 可点击元素不吞点击')
ok(/<span class="app-selector" data-tauri-drag-region="false">/.test(src), '应用下拉触发器标了 false')
const dragCount = (src.match(/[: ]data-tauri-drag-region=/g) || []).length
ok(dragCount === 4, `拖动属性只有 4 处（页面根 / 容器 / 标题行 / 下拉触发器），实际 ${dragCount}`)

console.log('\n4. Windows 保持原有行为')
ok(/const ownsWindowDrag\s*=/.test(src), '存在 ownsWindowDrag 判定（只影响新增的页面/容器拖动区）')
ok(/is-windows/.test(src.slice(0, src.indexOf('<template>'))), 'ownsWindowDrag 排除 Windows（原生标题栏）')

console.log('\n5. 顶部高度变量仍在（红绿灯留白不丢）')
ok(/--cc-desktop-titlebar/.test(read('src/main.css')), 'main.css 仍定义 --cc-desktop-titlebar')
ok(/padding:\s*calc\(10px \+ var\(--cc-desktop-titlebar/.test(style), '内容区顶部内边距仍让出标题栏高度')
ok(/--cc-desktop-titlebar/.test(read('src/components/AgentSideRail.vue')), '侧栏仍让出标题栏高度')

console.log(`\n通过 ${passed} / ${passed + failed}`)
if (failed) process.exit(1)
