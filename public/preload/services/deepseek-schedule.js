// DeepSeek 峰谷时段（只读纯函数，不碰网络 / DB）。
//
// 官方规则（北京时间，固定 UTC+8，无夏令时）：
//   高峰：周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00
//   其余全部为空闲（谷）：12:00–14:00、18:00–次日 9:00、周末全天、法定节假日全天
// 谷价恰为峰价的一半，本模块只判定时段，不计算价格。
//
// 法定节假日数据来自中国政府网 / 国务院办公厅的当年放假通知（下表注明来源与采集日期）。
// 表带 coveredThroughYear：当前年份未被覆盖时，调用方必须提示用户，不能静默按峰价算。
//
// 只在 preload 里算：渲染层拿到的是 { isPeak, nextChangeAt }，不重复实现规则。

// 来源（采集日期 2026-12-05）：
//   2026：国务院办公厅关于 2026 年部分节假日安排的通知
//         https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
//   2027：国务院办公厅关于 2027 年部分节假日安排的通知
//         https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm
// 只登记「放假」区间（含其中的周末）；调休上班的周末仍是周末，按谷价处理。
const HOLIDAY_RANGES = {
  2026: [
    ['2026-01-01', '2026-01-03'], // 元旦
    ['2026-02-15', '2026-02-23'], // 春节
    ['2026-04-04', '2026-04-06'], // 清明节
    ['2026-05-01', '2026-05-05'], // 劳动节
    ['2026-06-19', '2026-06-21'], // 端午节
    ['2026-09-25', '2026-09-27'], // 中秋节
    ['2026-10-01', '2026-10-07'], // 国庆节
  ],
  2027: [
    ['2027-01-01', '2027-01-03'], // 元旦
    ['2027-02-05', '2027-02-13'], // 春节
    ['2027-04-03', '2027-04-05'], // 清明节
    ['2027-05-01', '2027-05-05'], // 劳动节
    ['2027-06-09', '2027-06-09'], // 端午节
    ['2027-09-15', '2027-09-15'], // 中秋节
    ['2027-10-01', '2027-10-07'], // 国庆节
  ],
}

const COVERED_THROUGH_YEAR = Math.max(...Object.keys(HOLIDAY_RANGES).map(Number))
const BEIJING_OFFSET_MS = 8 * 3600 * 1000
const DAY_MS = 24 * 3600 * 1000
// 一天里状态可能翻转的时刻（北京时间分钟数）：零点、9:00、12:00、14:00、18:00
const CHANGE_MINUTES = [0, 9 * 60, 12 * 60, 14 * 60, 18 * 60]
// 春节最长连休 9 天，叠加前后周末仍不足 3 周；40 天足够找到下一次翻转
const SEARCH_DAYS = 40

const dayKeyOfMs = (ms) => {
  const shifted = new Date(ms + BEIJING_OFFSET_MS)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// 每个年份的法定节假日日期集合（展开区间，按需构建并缓存）
const holidayCache = new Map()
const holidaySetOfYear = (year) => {
  if (holidayCache.has(year)) return holidayCache.get(year)
  const set = new Set()
  const ranges = HOLIDAY_RANGES[year] || []
  for (const [start, end] of ranges) {
    let cursor = Date.parse(`${start}T00:00:00Z`)
    const last = Date.parse(`${end}T00:00:00Z`)
    while (cursor <= last) {
      set.add(dayKeyOfMs(cursor))
      cursor += DAY_MS
    }
  }
  holidayCache.set(year, set)
  return set
}

const isHolidayMs = (ms) => {
  const key = dayKeyOfMs(ms)
  const year = Number(key.slice(0, 4))
  return holidaySetOfYear(year).has(key)
}

const beijingParts = (ms) => {
  const shifted = new Date(ms + BEIJING_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(), // 0 = 周日
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  }
}

const isPeakAt = (ms) => {
  const parts = beijingParts(ms)
  if (parts.weekday === 0 || parts.weekday === 6) return false
  if (isHolidayMs(ms)) return false
  const m = parts.minutes
  return (m >= 9 * 60 && m < 12 * 60) || (m >= 14 * 60 && m < 18 * 60)
}

const startOfBeijingDay = (ms) => Math.floor((ms + BEIJING_OFFSET_MS) / DAY_MS) * DAY_MS - BEIJING_OFFSET_MS

// 下一个时段翻转的绝对时刻（毫秒）。找不到时返回 null（正常年份不会发生）。
const nextChangeAt = (ms = Date.now()) => {
  const current = isPeakAt(ms)
  const dayStart = startOfBeijingDay(ms)
  for (let d = 0; d <= SEARCH_DAYS; d++) {
    for (const minutes of CHANGE_MINUTES) {
      const at = dayStart + d * DAY_MS + minutes * 60000
      if (at <= ms) continue
      if (isPeakAt(at) !== current) return at
    }
  }
  return null
}

const peakStateAt = (ms = Date.now()) => ({
  isPeak: isPeakAt(ms),
  nextChangeAt: nextChangeAt(ms),
})

// 北京时间日期键（YYYY-MM-DD）与年月，供平台用量接口归档每日金额
const dayKeyAt = (ms) => dayKeyOfMs(ms)
const beijingMonthOf = (ms) => {
  const parts = beijingParts(ms)
  return { year: parts.year, month: parts.month }
}

// 当年法定节假日表缺失的年份（当前年 > 已覆盖年份），需要 UI 明确提示
const uncoveredYearAt = (ms = Date.now()) => {
  const year = beijingParts(ms).year
  return year > COVERED_THROUGH_YEAR ? year : null
}

module.exports = {
  HOLIDAY_RANGES,
  COVERED_THROUGH_YEAR,
  isPeakAt,
  nextChangeAt,
  peakStateAt,
  uncoveredYearAt,
  dayKeyAt,
  beijingMonthOf,
  startOfBeijingDay,
  // 测试用
  _internal: { dayKeyOfMs, holidaySetOfYear, beijingParts },
}
