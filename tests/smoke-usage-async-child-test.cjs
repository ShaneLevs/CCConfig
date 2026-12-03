// 强制走 Electron Node 子进程 transport，覆盖 uTools 这类不支持 worker_threads 的宿主。
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const main = path.join(__dirname, 'smoke-usage-async-test.cjs')
const result = spawnSync(process.execPath, [main], {
  env: { ...process.env, CCCONFIG_USAGE_WORKER_TRANSPORT: 'child' },
  encoding: 'utf-8',
  timeout: 120000,
})

process.stdout.write(result.stdout || '')
process.stderr.write(result.stderr || '')
if (result.error) {
  console.error(result.error)
  process.exit(1)
}
process.exit(result.status ?? 1)
