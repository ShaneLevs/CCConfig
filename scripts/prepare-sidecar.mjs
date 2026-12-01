// 组装 Tauri 的 sidecar 资源目录：把 preload 构建产物与 sidecar 源码放到同一目录。
//
// 三者必须同级：
//   server.js  require('./services.js')、require('./utools-shim')
//   services.js 里 usage-async 用 __dirname 拼 services/usage-worker.js 的路径

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const dest = path.join(root, 'src-tauri/resources/sidecar')

const files = [
  // preload 源码入口（services/ 与 node_modules 在下面整体复制）
  [path.join(root, 'dist/preload/services.js'), 'services.js'],
  // sidecar 自身
  [path.join(root, 'desktop/sidecar/server.js'), 'server.js'],
  [path.join(root, 'desktop/sidecar/utools-shim.js'), 'utools-shim.js'],
  [path.join(root, 'desktop/sidecar/package.json'), 'package.json'],
  // 共享本地文档库（与 uTools preload 同一份实现）；同时覆盖开发期的转发文件
  [path.join(root, 'public/preload/services/local-db.js'), 'local-db.js'],
  [path.join(root, 'public/preload/services/legacy.js'), 'legacy.js'],
]

fs.mkdirSync(dest, { recursive: true })

for (const [src, name] of files) {
  if (!fs.existsSync(src)) {
    console.error(`[prepare-sidecar] 缺少 ${src}；请先执行 npm run build 生成 dist/preload`)
    process.exit(1)
  }
  fs.copyFileSync(src, path.join(dest, name))
  const size = (fs.statSync(src).size / 1024).toFixed(0)
  console.log(`[prepare-sidecar] ${name}  ${size} KB`)
}

// preload 现在按源码模块加载：services.js 会 require ./services/* 和随包 node_modules。
for (const [src, name] of [
  [path.join(root, 'dist/preload/services'), 'services'],
  [path.join(root, 'dist/preload/node_modules'), 'node_modules'],
  [path.join(root, 'dist/preload/shared'), 'shared'],
]) {
  if (!fs.existsSync(src)) {
    console.error(`[prepare-sidecar] 缺少 ${src}；请先执行 npm run build 生成 dist/preload`)
    process.exit(1)
  }
  fs.rmSync(path.join(dest, name), { recursive: true, force: true })
  fs.cpSync(src, path.join(dest, name), { recursive: true })
  console.log(`[prepare-sidecar] ${name}/  已复制`)
}

console.log(`[prepare-sidecar] 输出目录 ${path.relative(root, dest)}`)
