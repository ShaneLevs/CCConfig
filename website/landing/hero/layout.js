/**
 * 宣传头图的盘面几何。
 *
 * 十五个图标沿一条带倾角的椭圆均分排布，半径在内外两档之间交替，
 * 相邻两个一外一内，所以间距比排成正圆更松，图标可以画得更大。
 * 图标边长由「相邻中心距 - 间距」反推，迭代几轮收敛，
 * 保证任何容器尺寸下都不互相咬住、也不溢出。
 * 最近图标到圆心的距离单独返回，供组件限制中心 logo 的大小。
 */

export const RING_COUNT = 15
export const COMPACT_BREAKPOINT = 900

const TILT = (-9 * Math.PI) / 180
const SQUASH = 0.92
const GAP = 12

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

// 一外一内交替；起始角让图标不落在正上方正中
const RADII = [1.0, 0.7, 0.97, 0.68, 1.0, 0.74, 0.97, 0.69, 1.0, 0.72, 0.97, 0.67, 1.0, 0.73, 0.97]
const START = -Math.PI / 2 + 0.16
const TILTS = [-9, 8, 11, -8, 9, -10, 10, -9, 12, -11, 8, -10, 10, -12, 9]

// 带倾角的方形图标在水平 / 垂直方向的外接半宽系数
const halfExtent = (tilt) => {
  const rad = (Math.abs(tilt) * Math.PI) / 180
  return Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad))
}

const tiltOf = (i) => TILTS[i % TILTS.length]

// 在给定图标边长下把 15 个图标摆到椭圆上，返回相对盘心的偏移
function place(width, height, size) {
  const halfW = width / 2
  const halfH = height / 2
  return RADII.map((r, i) => {
    const tilt = tiltOf(i)
    const inset = (size * halfExtent(tilt)) / 2
    const angle = START + (i / RING_COUNT) * Math.PI * 2
    const ex = Math.cos(angle) * (halfW - inset) * r
    const ey = Math.sin(angle) * (halfH - inset) * r * SQUASH
    return {
      index: i,
      tilt,
      x: ex * Math.cos(TILT) - ey * Math.sin(TILT),
      y: ex * Math.sin(TILT) + ey * Math.cos(TILT),
    }
  })
}

// 相邻图标中心距的最小值，以及图标到盘边的最小余量
function audit(icons, width, height, size) {
  let minDist = Infinity
  for (let a = 0; a < icons.length; a++) {
    for (let b = a + 1; b < icons.length; b++) {
      minDist = Math.min(minDist, Math.hypot(icons[a].x - icons[b].x, icons[a].y - icons[b].y))
    }
  }
  let minMargin = Infinity
  for (const icon of icons) {
    const half = (size * halfExtent(icon.tilt)) / 2
    minMargin = Math.min(
      minMargin,
      width / 2 - Math.abs(icon.x) - half,
      height / 2 - Math.abs(icon.y) - half,
    )
  }
  return { minDist, minMargin }
}

export function computeHeroLayout(width, height) {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const compact = w < COMPACT_BREAKPOINT
  // 盘面四周留白：宽屏多留一点给悬停放大，窄屏收紧
  const pad = clamp(Math.min(w, h) * (compact ? 0.05 : 0.07), 10, 40)
  const innerW = w - pad * 2
  const innerH = h - pad * 2
  const ringR = Math.min(innerW, innerH) / 2

  // 先给一个乐观的边长，再按「相邻间距 - GAP」和「贴边余量」收敛
  let size = clamp(ringR * 0.3, 16, 66)
  let icons = place(innerW, innerH, size)
  for (let i = 0; i < 8; i++) {
    const { minDist, minMargin } = audit(icons, innerW, innerH, size)
    // 外接包围盒按 1.18 估，留出旋转后的空隙
    const byGap = (minDist - GAP) / 1.18
    const byMargin = size + minMargin * 2
    const next = Math.max(14, Math.min(size, byGap, byMargin))
    if (Math.abs(next - size) < 0.5) {
      size = next
      break
    }
    size = next
    icons = place(innerW, innerH, size)
  }

  const squashed = icons.map((icon) => ({
    index: icon.index,
    x: Math.round(icon.x),
    y: Math.round(icon.y),
    size: Math.round(size),
    tilt: icon.tilt,
  }))

  // 中心可用半径：最近图标包围盒到圆心的距离，扣掉它自身的一半
  const innerClear = squashed.reduce((min, icon) => {
    const half = (icon.size * halfExtent(icon.tilt)) / 2
    return Math.min(min, Math.hypot(icon.x, icon.y) - half)
  }, ringR)

  return { width: w, height: h, cx: w / 2, cy: h / 2, compact, icons: squashed, innerClear, maxR: ringR }
}
