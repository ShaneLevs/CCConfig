// 订阅登录态采集 worker（Cookie 扫描）。
//
// 为什么单独一个 worker：findCookies 要遍历已知浏览器 → 自动发现（实测 330ms 扫 1500+ 目录）
// → Firefox → Safari，未命中时全部走完；macOS 上取钥匙串密钥还可能等一个没人点的授权框
// （单浏览器 5s 超时）。这些全是同步 I/O，留在主线程就会把弹窗、下拉、托盘一起卡住。
//
// 协议：主线程 postMessage({ id, hosts, names, customDirs, preferredBrowser })；
// worker 回 { id, ok:true, result } 或 { id, ok:false, error }。
// result 就是 browser-cookies.findCookies 的返回值（纯 JSON）。
//
// 宿主兼容与 usage-worker.js 相同：worker_threads 优先，uTools / Electron 34 这类
// 裁剪了 V8 worker 平台的宿主由 worker-runner 改成 Electron Node 子进程 fork 本文件，
// 此时 parentPort 为空，改走 process IPC。
const { parentPort } = require('node:worker_threads')

const childProcessIpc = !parentPort && typeof process.send === 'function'
if (!parentPort && !childProcessIpc) {
  throw new Error('Cookie 采集 worker 缺少可用的 IPC 通道')
}

const send = (message) => {
  if (parentPort) parentPort.postMessage(message)
  else process.send(message)
}

// 按需加载：worker 起进程本身要快，真正扫描时才碰 sqlite / 钥匙串
const scan = (payload) => {
  const { findCookies } = require('./browser-cookies')
  return findCookies({
    hosts: Array.isArray(payload.hosts) ? payload.hosts : [],
    names: Array.isArray(payload.names) ? payload.names : [],
    customDirs: Array.isArray(payload.customDirs) ? payload.customDirs : [],
    preferredBrowser: typeof payload.preferredBrowser === 'string' ? payload.preferredBrowser : '',
  })
}

const handleMessage = (payload) => {
  const id = payload && payload.id
  try {
    const result = scan(payload || {})
    send({ id, ok: true, result })
  } catch (e) {
    send({ id, ok: false, error: String((e && e.message) || e) })
  }
}

if (parentPort) parentPort.on('message', handleMessage)
else process.on('message', handleMessage)
