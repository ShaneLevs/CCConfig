/**
 * 宣传头图的盘面几何。
 * 原型用固定 1600×900 画布；这里把同样的极坐标换算到任意容器尺寸：
 * 图标只保存 angle / r（相对半径的方向与距离），真实半径按容器宽高求解。
 *
 * 保证不溢出、不重叠的三步：
 * 1. 图标有自身倾角，按倾角把方形外框换成外接包围盒（半边长 × (|cos|+|sin|)）。
 * 2. 半径变大时图标也变大，包围盒是半径的线性函数，迭代几轮即可收敛到容器内。
 * 3. 紧凑档给中心锁标留一块矩形空位，与它相交的图标沿径向推到刚好让开。
 */

import { agents } from '../content.js'

const TILT = (-9 * Math.PI) / 180
const SQUASH = 0.92

// 设计稿里图标 r 的取值范围（由 1600×900 画布换算）
const R_MIN = 0.48
const R_MAX = 0.95
// 紧凑档把图标统一外推到这一圈，给中心锁标留出空位
const COMPACT_R_MIN = 0.7
const COMPACT_R_MAX = 1

export const COMPACT_BREAKPOINT = 960

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

// 带倾角的方形图标在水平 / 垂直方向的外接半宽系数
const halfExtent = (tilt) => {
  const rad = (Math.abs(tilt) * Math.PI) / 180
  return Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad))
}

// 图标边长：box 是设计稿边长基准，near 越大（离观者越近）越大；
// 盘面变小时按比例补一档，让窄屏不至于变成一圈小点。
const iconSize = (agent, maxR, cap) =>
  clamp(agent.box * 0.82 * (0.84 + 0.28 * agent.near) * (maxR / 720) * clamp(460 / maxR, 1, cap), 16, 84)

const radiusOf = (agent, compact) =>
  compact
    ? COMPACT_R_MIN + ((agent.r - R_MIN) / (R_MAX - R_MIN)) * (COMPACT_R_MAX - COMPACT_R_MIN)
    : agent.r

// 极坐标 → 盘面坐标（含倾斜与压扁）
function place(agent, compact, maxR) {
  const r = radiusOf(agent, compact) * maxR
  const x = Math.cos(agent.angle) * r
  const y = Math.sin(agent.angle) * r * SQUASH
  return {
    x: x * Math.cos(TILT) - y * Math.sin(TILT),
    y: x * Math.sin(TILT) + y * Math.cos(TILT),
  }
}

// 紧凑档中心只留 logo（产品名与副标题移到圆盘下方），所以锁标占位按 logo 尺寸给
const lockReserve = (width, height) => ({
  halfW: clamp(width * 0.16, 46, 72),
  halfH: clamp(height * 0.16, 46, 72),
})

// 与锁标矩形相交时，沿位移最小的方向把图标整个推出去
function clearLock(pos, half, reserve) {
  let { x, y } = pos
  const ox = Math.min(x + half, reserve.halfW) - Math.max(x - half, -reserve.halfW)
  const oy = Math.min(y + half, reserve.halfH) - Math.max(y - half, -reserve.halfH)
  if (ox <= 0 || oy <= 0) return { x, y }

  // 两个方向各自还需要移动多少才能完全离开矩形
  const pushX = reserve.halfW + half - Math.abs(x)
  const pushY = reserve.halfH + half - Math.abs(y)
  if (pushX <= pushY) x += Math.sign(x || 1) * pushX
  else y += Math.sign(y || 1) * pushY
  return { x, y }
}

function solveMaxR(width, height, compact, reserve) {
  const halfW = width / 2 - Math.max(4, width * 0.012)
  const halfH = height / 2 - Math.max(4, height * 0.012)
  const cap = compact ? 1.5 : 1.45

  let maxR = Math.max(60, Math.min(halfW, halfH) * 1.4)
  for (let i = 0; i < 10; i++) {
    let extentX = 0
    let extentY = 0
    for (const agent of agents) {
      const half = (iconSize(agent, maxR, cap) / 2) * halfExtent(agent.tilt)
      const pos = reserve ? clearLock(place(agent, compact, maxR), half, reserve) : place(agent, compact, maxR)
      extentX = Math.max(extentX, Math.abs(pos.x) + half)
      extentY = Math.max(extentY, Math.abs(pos.y) + half)
    }
    const next = clamp(Math.min(halfW / (extentX / maxR), halfH / (extentY / maxR)), 60, 660)
    if (Math.abs(next - maxR) < 0.5) {
      maxR = next
      break
    }
    maxR = next
  }
  return maxR
}

export function computeHeroLayout(width, height) {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const compact = w < COMPACT_BREAKPOINT
  const cap = compact ? 1.5 : 1.45
  const reserve = compact ? lockReserve(w, h) : null

  const maxR = solveMaxR(w, h, compact, reserve)

  const icons = agents.map((agent) => {
    const half = (iconSize(agent, maxR, cap) / 2) * halfExtent(agent.tilt)
    const pos = reserve ? clearLock(place(agent, compact, maxR), half, reserve) : place(agent, compact, maxR)
    return {
      id: agent.id,
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      size: Math.round(iconSize(agent, maxR, cap)),
      tilt: agent.tilt,
    }
  })

  // 中心锁标可用的半径：内圈图标包围盒到圆心的最近距离
  const innerClear = icons.reduce((min, icon) => {
    const half = (icon.size * halfExtent(icon.tilt)) / 2
    return Math.min(min, Math.hypot(icon.x, icon.y) - half)
  }, maxR)

  return { width: w, height: h, cx: w / 2, cy: h / 2, maxR, compact, icons, innerClear }
}
