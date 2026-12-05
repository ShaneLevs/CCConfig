// 后台 worker 的宿主适配层（统计 usage-async 与订阅 Cookie 采集共用）。
//
// 为什么需要两层：
//   - 正常宿主用 worker_threads：线程内没有 DOM，但能跑 Node 的 fs / sqlite / 子进程；
//   - 部分 Electron 宿主（目前是 uTools / Electron 34）裁剪了 V8 worker 平台：
//     require('node:worker_threads') 正常，但 new Worker() 直接抛
//     "V8 platform ... does not support creating Workers"。此时回退到宿主自带的
//     Electron Node 子进程（ELECTRON_RUN_AS_NODE=1）+ IPC，仍然在独立进程里跑重活。
//
// 两条通道对外都是 EventEmitter：postMessage / terminate，事件 message / error / exit，
// 只覆盖调用方实际用到的子集。调用方不需要知道当前是哪种通道。
//
// 「本宿主不支持 worker_threads」只探测一次就记住：同一进程里不同 worker 文件面对的是
// 同一个 V8 平台，逐个重试只会让第二次调用再抛一次同样的错。
const fs = require('node:fs')
const path = require('node:path')
const { Worker } = require('node:worker_threads')
const { fork } = require('node:child_process')
const { EventEmitter } = require('node:events')

let workerThreadsUnsupported = false

// 源码直接 require 时 worker 与调用方同目录；dist / sidecar 里 services.js 在 preload
// 根目录，worker 在 services/ 子目录。两处都兼容。
const resolveWorkerPath = (filename) => {
  const direct = path.join(__dirname, filename)
  return fs.existsSync(direct) ? direct : path.join(__dirname, 'services', filename)
}

const createChildProcessRunner = (workerPath, label = 'worker') => {
  const child = fork(workerPath, [], {
    execPath: process.execPath,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
  })
  const runner = new EventEmitter()
  runner.__kind = 'child'
  runner.__dead = false
  runner.postMessage = (msg) => {
    if (!child.connected) throw new Error(`${label} 子进程 IPC 已关闭`)
    child.send(msg)
  }
  runner.terminate = () => {
    try {
      child.kill()
    } catch {
      /* ignore */
    }
    return Promise.resolve()
  }
  child.on('message', (msg) => runner.emit('message', msg))
  child.once('error', (error) => {
    runner.__dead = true
    runner.emit('error', error)
  })
  child.once('exit', (code, signal) => {
    runner.__dead = true
    runner.emit('exit', code, signal)
  })
  return runner
}

/**
 * @param {string} workerPath  worker 脚本的绝对路径
 * @param {{ forceChild?: boolean, label?: string }} options
 *   forceChild 为 true 时跳过 worker_threads（测试与排障用）；
 *   label 只影响日志前缀（`[usage-async]` / `[cookie-async]`）。
 */
const createWorkerRunner = (workerPath, { forceChild = false, label = 'worker' } = {}) => {
  if (forceChild) return createChildProcessRunner(workerPath, label)
  if (!workerThreadsUnsupported) {
    try {
      return new Worker(workerPath)
    } catch (e) {
      workerThreadsUnsupported = true
      console.warn(`[${label}-async] 宿主不支持 worker_threads，改用 Node 子进程:`, e.message)
    }
  }
  return createChildProcessRunner(workerPath, label)
}

module.exports = {
  createWorkerRunner,
  resolveWorkerPath,
  workerThreadsUnsupported: () => workerThreadsUnsupported,
}
