import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { build as esbuildBuild } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'))

// 双 target：默认产出 uTools 插件（dist/），CCCONFIG_TARGET=app 产出桌面版（dist-app/）
const IS_APP = process.env.CCCONFIG_TARGET === 'app'
const OUT_DIR = IS_APP ? 'dist-app' : 'dist'
const PRELOAD_SRC = path.resolve(__dirname, 'public/preload')

// preload 以源码模块形态发布：services.js 只做入口装配，依赖放在随包 node_modules。
// 不把 services/ 与依赖合并成单文件，审核时可直接逐文件核对，增量改动也不会整包重下。
const pruneSourceMaps = (dir) => {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      // 依赖包的可执行软链对 preload 无用，Windows 打包容易出问题，直接清掉。
      if (entry.name === '.bin') fs.rmSync(p, { recursive: true, force: true })
      else pruneSourceMaps(p)
    } else if (entry.name.endsWith('.map')) {
      fs.rmSync(p, { force: true })
    }
  }
}

const copyPreloadSource = (outDir) => {
  fs.copyFileSync(path.join(PRELOAD_SRC, 'services.js'), path.join(outDir, 'services.js'))
  fs.copyFileSync(path.join(PRELOAD_SRC, 'package.json'), path.join(outDir, 'package.json'))
  for (const name of ['services', 'node_modules']) {
    const dest = path.join(outDir, name)
    fs.rmSync(dest, { recursive: true, force: true })
    fs.cpSync(path.join(PRELOAD_SRC, name), dest, { recursive: true })
  }
  const sharedI18n = path.join(outDir, 'shared', 'i18n')
  fs.rmSync(sharedI18n, { recursive: true, force: true })
  fs.cpSync(path.resolve(__dirname, 'shared/i18n'), sharedI18n, { recursive: true })
  pruneSourceMaps(path.join(outDir, 'node_modules'))
}

function bundlePreloadPlugin() {
  // 桌面与 uTools 都从 dist/preload 取源码入口；所有目标统一将 electron 交给宿主运行时。
  const preloadExternal = ['electron']
  const buildPreload = async () => {
    const outDir = path.resolve(__dirname, 'dist/preload')
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })
    // 自定义窗口 preload 不经过 Vite 的 HTML 入口：单独打成 CJS，供 createBrowserWindow 加载。
    await esbuildBuild({
      entryPoints: [path.resolve(__dirname, 'public/preload/panel-bridge.js')],
      bundle: true,
      platform: 'node',
      target: 'node18',
      outfile: path.join(outDir, 'panel-bridge.js'),
      format: 'cjs',
      external: preloadExternal,
      allowOverwrite: true,
      logLevel: 'info',
    })
    copyPreloadSource(outDir)
    // 统计 worker 也按源码随 services/ 发布，不再单独打成 800KB+ 的构建产物。
    // 共享面板静态页按发行目标分别落到 dist/panel.html 与 dist-app/tray.html。
    // 开发服务器从 /panel.html 提供同一份页面，页面脚本仍是原生 JS，不依赖 Vite 入口。
    const panelHtml = fs.readFileSync(path.resolve(__dirname, 'shared/panel/panel.html'), 'utf8')
    const desktopAdapter = fs.readFileSync(path.resolve(__dirname, 'shared/panel/desktop-adapter.js'), 'utf8')
    const outRoot = path.resolve(__dirname, OUT_DIR)
    if (!fs.existsSync(outRoot)) fs.mkdirSync(outRoot, { recursive: true })
    fs.writeFileSync(
      path.join(outRoot, IS_APP ? 'tray.html' : 'panel.html'),
      IS_APP
        ? panelHtml.replace('</head>', '<script>' + desktopAdapter + '</script></head>')
        : panelHtml,
      'utf8',
    )
    // 依赖按源码 require 从随包 node_modules 解析；只清理 uTools 打包会拒绝的 .map 调试文件。
    pruneSourceMaps(path.join(outDir, 'node_modules'))
  }
  return {
    name: 'bundle-preload',
    async buildStart() { await buildPreload() },
    async closeBundle() {
      await buildPreload()
      // 桌面版前端不需要 preload 目录：preload 已由 prepare-sidecar 组装到 Tauri resources，
      // public/preload 被 Vite 复制进 dist-app 只会白白带上 node_modules。
      if (IS_APP) {
        fs.rmSync(path.resolve(__dirname, 'dist-app/preload'), { recursive: true, force: true })
      }
      // 清理构建产物中的 macOS 系统文件（uTools 打包可能拒绝 .DS_Store）
      const walk = (dir) => {
        if (!fs.existsSync(dir)) return
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, entry.name)
          if (entry.isDirectory()) walk(p)
          else if (entry.name === '.DS_Store') fs.rmSync(p, { force: true })
        }
      }
      walk(path.resolve(__dirname, 'dist'))
    },
    async configureServer(server) {
      await buildPreload()
      server.middlewares.use('/panel.html', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(fs.readFileSync(path.resolve(__dirname, 'shared/panel/panel.html'), 'utf8'))
      })
      server.middlewares.use('/preload/panel-bridge.js', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
        res.end(fs.readFileSync(path.join(path.resolve(__dirname, 'dist/preload'), 'panel-bridge.js'), 'utf8'))
      })
      const watcher = server.watcher
      watcher.add(path.resolve(__dirname, 'public/preload/**'))
      // 共享文案目录会被 esbuild 内联进 services.js；共享面板与适配层也要触发静态页重建。
      watcher.add(path.resolve(__dirname, 'shared/i18n/**'))
      watcher.add(path.resolve(__dirname, 'shared/panel/**'))
      watcher.on('change', async (file) => {
        const normalized = file.replace(/\\/g, '/')
        if (
          normalized.includes('public/preload/') ||
          normalized.includes('shared/i18n/') ||
          normalized.includes('shared/panel/')
        ) {
          console.log('[preload] 文件变动，重新构建...')
          await buildPreload()
        }
      })
    },
  }
}

// 桌面版需要在 Vue 挂载前同步装上 window.utools / window.services 垫片。
// 内联注入而不是外部 <script src>：避免 Vite 把该文件当 asset 解析，也少一个请求。
function injectAppShimPlugin() {
  return {
    name: 'inject-app-shim',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!IS_APP) return html
        const shim = fs.readFileSync(path.resolve(__dirname, 'desktop/bridge/window-shim.js'), 'utf8')
        return {
          html,
          tags: [{ tag: 'script', children: shim, injectTo: 'head-prepend' }],
        }
      },
    },
    closeBundle() {
      if (!IS_APP) return
      // 引导页仍是桌面版独立静态页；tray.html 由 bundlePreloadPlugin 从共享面板生成。
      fs.copyFileSync(
        path.resolve(__dirname, 'desktop/guide.html'),
        path.resolve(__dirname, OUT_DIR, 'guide.html')
      )
    },
  }
}

// TDesign 的通用 <t-icon> 默认会从 tdesign.gtimg.com 动态加载图标脚本。
// 项目只使用随包 SVG 图标，构建时关闭这一默认值，避免被误触发运行时外链。
const disableTDesignIconCdnPlugin = {
  name: 'disable-tdesign-icon-cdn',
  enforce: 'pre',
  resolveId(source, importer) {
    if (
      source === './props/props.js' &&
      /tdesign-icons-vue-next\/esm\/svg-sprite\//.test((importer || '').replace(/\\/g, '/'))
    ) {
      return path.resolve(__dirname, 'scripts/tdesign-icon-svg-props.mjs')
    }
    return null
  },
}

export default defineConfig({
  plugins: [
    disableTDesignIconCdnPlugin,
    vue(),
    bundlePreloadPlugin(),
    injectAppShimPlugin(),
    {
      name: 'remove-crossorigin',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html.replace(/ crossorigin/g, '')
        },
      },
    },
  ],
  base: './',
  // 「关于」页展示的客户端版本：构建时取自 package.json（version:check 保证与 plugin.json / Cargo 一致）
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: OUT_DIR,
    // uTools 以 file:// 加载单页插件，拆 chunk 会引入 ES module 跨文件加载风险；
    // 主包体积主要来自 TDesign 全量组件 + 图标库，本地加载无性能瓶颈，故仅调高阈值
    chunkSizeWarningLimit: 2200,
  },
})
