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

// dev 服务器与生产构建都会写 dist/preload（dev 供 uTools 开发者工具加载 preload），
// 而生产构建的 prepareOutDir 会清空整个 outDir。两个进程同时删/建同一批目录时，
// rmSync 抛 ENOTEMPTY、cpSync 抛 ENOENT 都是这个竞态，重试只能降低概率。
// 这里用文件锁把两边的写入串行化：构建从 buildStart 一直持有到 closeBundle。
const RETRYABLE_FS_CODES = new Set(['ENOTEMPTY', 'EBUSY', 'EPERM', 'EACCES', 'EMFILE', 'ENFILE', 'EEXIST'])
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const withFsRetry = async (action, retries = 8) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return action()
    } catch (error) {
      if (!RETRYABLE_FS_CODES.has(error.code) || attempt >= retries) throw error
      await sleep(50 * (attempt + 1))
    }
  }
}

// 锁放在 node_modules（已被 .gitignore 忽略），不会被 Vite 清空 dist 时删掉。
const LOCK_PATH = path.resolve(__dirname, 'node_modules/.cache/ccconfig-dist.lock')

const lockHolderAlive = () => {
  let pid
  try {
    pid = Number.parseInt(fs.readFileSync(LOCK_PATH, 'utf8').trim(), 10)
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM 说明进程存在但属于其他用户，仍算存活。
    return error.code === 'EPERM'
  }
}

// 返回释放函数。持锁进程被 Ctrl-C 杀掉会留下孤儿锁，靠 pid 存活判断回收。
const acquireDistLock = async ({ timeout = 180000 } = {}) => {
  fs.mkdirSync(path.dirname(LOCK_PATH), { recursive: true })
  const started = Date.now()
  for (;;) {
    try {
      const fd = fs.openSync(LOCK_PATH, 'wx')
      fs.writeSync(fd, String(process.pid))
      fs.closeSync(fd)
      return () => {
        try {
          fs.unlinkSync(LOCK_PATH)
        } catch {
          // 已被清理或替换，忽略。
        }
      }
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    if (!lockHolderAlive()) {
      try {
        fs.unlinkSync(LOCK_PATH)
      } catch {
        // 另一个等待者已经清掉，下一轮重新抢。
      }
      continue
    }
    if (Date.now() - started > timeout) {
      throw new Error(`[preload] 等待 dist 写入锁超时（${LOCK_PATH}），请结束残留的 vite 进程后重试`)
    }
    await sleep(100)
  }
}

// 同一进程内也要排队：同时抢锁会让后来者一直等自己已持有的锁。
let lockQueue = Promise.resolve()
const withDistLock = (action) => {
  const run = async () => {
    const release = await acquireDistLock()
    try {
      return await action()
    } finally {
      release()
    }
  }
  const next = lockQueue.then(run, run)
  lockQueue = next.catch(() => {})
  return next
}

const replaceDir = async (src, dest) => {
  await withFsRetry(() => fs.rmSync(dest, { recursive: true, force: true }), 3)
  await withFsRetry(() => fs.cpSync(src, dest, { recursive: true }))
}

// 单文件同样先写临时文件再 rename，读侧不会读到写了一半的内容。
const replaceFile = async (src, dest) => {
  const tmp = `${dest}.tmp-${process.pid}-${Date.now()}`
  await withFsRetry(() => fs.copyFileSync(src, tmp))
  await withFsRetry(() => fs.renameSync(tmp, dest))
}

// preload 以源码模块形态发布：services.js 只做入口装配，依赖放在随包 node_modules。
// 不把 services/ 与依赖合并成单文件，审核时可直接逐文件核对，增量改动也不会整包重下。
const pruneSourceMaps = async (dir) => {
  if (!fs.existsSync(dir)) return
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    if (RETRYABLE_FS_CODES.has(error.code) || error.code === 'ENOENT') return
    throw error
  }
  for (const entry of entries) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      // 依赖包的可执行软链对 preload 无用，Windows 打包容易出问题，直接清掉。
      if (entry.name === '.bin') await withFsRetry(() => fs.rmSync(p, { recursive: true, force: true }))
      else await pruneSourceMaps(p)
    } else if (entry.name.endsWith('.map')) {
      try {
        fs.rmSync(p, { force: true })
      } catch (error) {
        if (!RETRYABLE_FS_CODES.has(error.code) && error.code !== 'ENOENT') throw error
      }
    }
  }
}

const copyPreloadSource = async (outDir) => {
  await replaceFile(path.join(PRELOAD_SRC, 'services.js'), path.join(outDir, 'services.js'))
  await replaceFile(path.join(PRELOAD_SRC, 'package.json'), path.join(outDir, 'package.json'))
  for (const name of ['services', 'node_modules']) {
    await replaceDir(path.join(PRELOAD_SRC, name), path.join(outDir, name))
  }
  await replaceDir(path.resolve(__dirname, 'shared/i18n'), path.join(outDir, 'shared', 'i18n'))
  await pruneSourceMaps(path.join(outDir, 'node_modules'))
}

function bundlePreloadPlugin() {
  // 桌面与 uTools 都从 dist/preload 取源码入口；所有目标统一将 electron 交给宿主运行时。
  const preloadExternal = ['electron']
  // 生产构建（build）从 buildStart 一直持锁到 closeBundle，覆盖 Vite 清空 outDir 与公共目录复制。
  // dev 服务器也会触发 buildStart，但它靠 buildPreloadForDev 逐次抢锁，不能在这里长持。
  let buildCommand = 'build'
  let releaseBuildLock = null
  const runPreloadBuild = async () => {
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
    await copyPreloadSource(outDir)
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
    await pruneSourceMaps(path.join(outDir, 'node_modules'))
  }
  // dev 下 buildStart、closeBundle 与文件监听可能重叠触发；串行化后同一进程不会互相删目录，
  // 跨进程（dev 服务器与 npm run build）由 dist 写入锁保证。
  let queue = Promise.resolve()
  const buildPreload = () => {
    queue = queue.then(runPreloadBuild, runPreloadBuild)
    return queue
  }
  // dev 服务器没有持有构建锁，写入前单独抢一次；生产构建已在锁内，直接调用避免自锁。
  const buildPreloadForDev = async () => {
    await withDistLock(buildPreload)
  }
  const releaseBuildLockOnce = () => {
    if (!releaseBuildLock) return
    releaseBuildLock()
    releaseBuildLock = null
  }
  return {
    name: 'bundle-preload',
    configResolved(config) {
      buildCommand = config.command
    },
    async buildStart() {
      if (buildCommand === 'build') {
        // 两个发行版都会写 dist/preload，Vite 又会清空各自 outDir，构建期间必须独占，
        // 否则同时运行的 dev 服务器写 preload 会失败。
        releaseBuildLock = await acquireDistLock()
        await buildPreload()
        return
      }
      await buildPreloadForDev()
    },
    // 构建失败时 closeBundle 不保证触发，这里按错误参数兜底释放，避免残留锁卡住 dev 服务器。
    buildEnd(error) {
      if (error) releaseBuildLockOnce()
    },
    async closeBundle() {
      // serve 模式下 dev 服务器关闭也会触发，这里没有产物要补，直接跳过。
      if (buildCommand !== 'build') return
      try {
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
      } finally {
        releaseBuildLockOnce()
      }
    },
    async configureServer(server) {
      await buildPreloadForDev()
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
          await buildPreloadForDev()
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
