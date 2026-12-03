// uTools 发版前的静态门禁：skill、声明与实际导出形式必须一致。
// 只读检查，不启动插件，不联网；供 version:check / build 前置执行。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const distDir = path.join(ROOT, 'dist')
const distAssets = path.join(distDir, 'assets')
const checkDist = process.argv.includes('--dist')
const fail = (message) => {
  console.error(`✗ uTools release check: ${message}`)
  process.exitCode = 1
}

const dist = () => {
  if (!fs.existsSync(distAssets)) return ''
  return fs.readdirSync(distAssets).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(distAssets, f), 'utf8')).join('\n')
}
const i18nText = ['zh-CN', 'en-US'].map((locale) => {
  const dir = path.join(ROOT, 'shared/i18n', locale)
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
}).join('\n')
const dangerousIconName = [...i18nText.matchAll(/["'`]([^"'`]*[\u4e00-\u9fff][^"'`]*)["'`]/g)]
  .map((m) => m[1].trim())
  .find((value) => /^[A-Za-z0-9_-]+$/.test(value) && value.length > 0)
if (dangerousIconName) fail(`文案段「${dangerousIconName}」会被 TDesign 运行时当作图标 CDN 名，必须移除该纯 ASCII 中文混排串`)
const skill = path.join(ROOT, '.agents/skills/utools-plugin-selfcheck/SKILL.md')
if (!fs.existsSync(skill)) fail('缺少 .agents/skills/utools-plugin-selfcheck/SKILL.md')

const publicCopy = [
  read('README.md'),
  read('README.en.md'),
].join('\n')
for (const forbidden of ['压缩加密字符串', '压缩加密', 'JSON 文件或', 'JSON file or']) {
  if (publicCopy.includes(forbidden)) fail(`公开文案仍含旧导出声称「${forbidden}」`)
}
if (!publicCopy.includes('明文 API Key')) fail('README.md 未说明导出字符串含明文 API Key')
if (!publicCopy.includes('plaintext API keys')) fail('README.en.md 未说明导出字符串含明文 API Key')

const exportEntrypoints = [
  ['src/composables/useConfigImportExport.js', 'showExportDialog'],
  ['src/Switch/common/ConfigView.vue', 'showExportDialog'],
  ['src/Switch/opencode/ConfigView.vue', 'showExportDialog'],
]
for (const [file, marker] of exportEntrypoints) {
  const text = read(file)
  if (!text.includes(marker)) fail(`${file} 缺少导出风险确认弹窗`)
  if (!text.includes('exportPlaintextKeyWarning')) fail(`${file} 缺少明文 Key 风险提示`)
}

const zh = JSON.parse(read('shared/i18n/zh-CN/common.json'))
const en = JSON.parse(read('shared/i18n/en-US/common.json'))
if (!zh.common?.exportPlaintextKeyWarning || !en.common?.exportPlaintextKeyWarning) {
  fail('缺少中英文明文 Key 风险提示文案')
}



if (checkDist) {
  const built = dist()
  if (!built) fail('dist/assets 不存在或没有 JS 产物，先运行 npm run build')
  if (!fs.readFileSync(path.join(distDir, 'index.html'), 'utf8').includes('email=no,telephone=no')) fail('dist/index.html 缺少 format-detection 保护')
  if (!built.includes('exportPlaintextKeyWarning') && !built.includes('明文 API Key') && !built.includes('plaintext API keys')) {
    fail('dist/ 导出入口没有明文 Key 风险提示')
  }
}

if (!process.exitCode) {
  console.log(checkDist
    ? '✓ uTools 发版门禁通过（包括 dist/ 导出风险提示）'
    : '✓ uTools 发版门禁通过（已安装自检 skill，导出风险文案一致）')
}
