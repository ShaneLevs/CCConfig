// DeepSeek 峰谷时段单测：node tests/smoke-deepseek-schedule.cjs
//
// 只测纯函数（北京时间规则、节假日表、下一翻转时刻），不联网、不碰 DB。
// 官方规则：周一至周五（不含法定节假日）9:00–12:00、14:00–18:00 为峰价，其余为谷价。
// 节假日数据来源见 services/deepseek-schedule.js 头注释（中国政府网通知，采集于 2026-12-05）。
const path = require('node:path')
const schedule = require('../public/preload/services/deepseek-schedule')

// 北京时间 → 绝对毫秒（用固定 +08:00 后缀，避免依赖测试机时区）
const at = (date, hh, mm = 0, ss = 0) =>
  Date.parse(`${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}+08:00`)

let passed = 0
let failed = 0
const ok = (cond, name) => {
  if (cond) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failed++
    console.error(`  ✗ ${name}`)
  }
}
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), `${name}（got=${JSON.stringify(a)} want=${JSON.stringify(b)}）`)

// 2026-03-10 是周二（非节假日），用来测纯工作日边界
const TUESDAY = '2026-03-10'

console.log('1. 工作日峰谷边界（北京时间）')
const boundaries = [
  ['08:59 谷', 8, 59, false],
  ['09:00 峰', 9, 0, true],
  ['11:59 峰', 11, 59, true],
  ['12:00 谷（午休）', 12, 0, false],
  ['13:59 谷（午休）', 13, 59, false],
  ['14:00 峰', 14, 0, true],
  ['17:59 峰', 17, 59, true],
  ['18:00 谷', 18, 0, false],
]
for (const [name, hh, mm, want] of boundaries) {
  eq(schedule.isPeakAt(at(TUESDAY, hh, mm)), want, `${name}`)
}

console.log('2. 周末全天谷价')
eq(schedule.isPeakAt(at('2026-03-14', 10, 0)), false, '周六 10:00 谷')
eq(schedule.isPeakAt(at('2026-03-14', 15, 0)), false, '周六 15:00 谷')
eq(schedule.isPeakAt(at('2026-03-15', 10, 0)), false, '周日 10:00 谷')
eq(schedule.isPeakAt(at('2026-03-15', 15, 0)), false, '周日 15:00 谷')

console.log('3. 法定节假日全天谷价')
// 2026 国庆 10-01 ~ 10-07（周四起），2026 春节 02-15 ~ 02-23
eq(schedule.isPeakAt(at('2026-10-02', 10, 0)), false, '2026 国庆白天谷')
eq(schedule.isPeakAt(at('2026-10-05', 15, 0)), false, '2026 国庆中段白天谷')
eq(schedule.isPeakAt(at('2026-02-18', 10, 0)), false, '2026 春节白天谷')
// 节后第一个工作日恢复峰价
eq(schedule.isPeakAt(at('2026-10-08', 10, 0)), true, '国庆后首个工作日 10:00 峰')
// 2027 表：春节 02-05 ~ 02-13、国庆 10-01 ~ 10-07
eq(schedule.isPeakAt(at('2027-02-08', 10, 0)), false, '2027 春节白天谷')
eq(schedule.isPeakAt(at('2027-10-04', 15, 0)), false, '2027 国庆白天谷')
eq(schedule.isPeakAt(at('2027-06-09', 10, 0)), false, '2027 端午（周三单日）白天谷')

console.log('4. nextChangeAt 从每个边界算下一翻转时刻')
const cases = [
  // [起点, 期望的下一翻转]
  [at(TUESDAY, 8, 59), at(TUESDAY, 9, 0)],
  [at(TUESDAY, 9, 0), at(TUESDAY, 12, 0)],
  [at(TUESDAY, 11, 59), at(TUESDAY, 12, 0)],
  [at(TUESDAY, 12, 0), at(TUESDAY, 14, 0)],
  [at(TUESDAY, 13, 59), at(TUESDAY, 14, 0)],
  [at(TUESDAY, 14, 0), at(TUESDAY, 18, 0)],
  [at(TUESDAY, 17, 59), at(TUESDAY, 18, 0)],
  // 18:00 之后谷价一直持续到次日 9:00
  [at(TUESDAY, 18, 0), at('2026-03-11', 9, 0)],
]
for (const [start, want] of cases) {
  eq(schedule.nextChangeAt(start), want, `${new Date(start).toISOString()} → 下一翻转`)
}

// 周六中午：谷价一直持续到下一个工作日（周一）9:00
eq(schedule.nextChangeAt(at('2026-03-14', 12, 0)), at('2026-03-16', 9, 0), '周六中午 → 周一 9:00')
// 节前最后一天 18:00：谷价跨过整个假期，到节后首个工作日 9:00
eq(schedule.nextChangeAt(at('2026-09-30', 18, 0)), at('2026-10-08', 9, 0), '国庆前夜 18:00 → 10-08 9:00')
// 假期最后一晚：次日就是工作日
eq(schedule.nextChangeAt(at('2026-10-07', 18, 0)), at('2026-10-08', 9, 0), '假期最后一晚 → 次日 9:00')

console.log('5. peakStateAt 组合')
const state = schedule.peakStateAt(at(TUESDAY, 10, 0))
eq(state.isPeak, true, 'peakStateAt 带上 isPeak')
eq(state.nextChangeAt, at(TUESDAY, 12, 0), 'peakStateAt 带上 nextChangeAt')

console.log('6. 节假日表覆盖年份')
eq(schedule.COVERED_THROUGH_YEAR, 2027, '节假日表覆盖到 2027 年')
eq(schedule.uncoveredYearAt(at(TUESDAY, 10, 0)), null, '2026 已覆盖，不警告')
eq(schedule.uncoveredYearAt(at('2027-05-05', 10, 0)), null, '2027 已覆盖，不警告')
eq(schedule.uncoveredYearAt(at('2028-05-05', 10, 0)), 2028, '2028 未覆盖，返回该年份用于警告')

console.log(`\n${failed === 0 ? '✅' : '❌'} passed=${passed} failed=${failed}`)
process.exit(failed === 0 ? 0 : 1)
