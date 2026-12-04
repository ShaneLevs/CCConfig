/**
 * 宣传头图的 Canvas 场景（移植自早期原型 design/hero.html，该文件已删除）。
 *
 * 与源文件的区别：
 * - 不写死 1600×900，盘面半径按容器尺寸重算，线条 / 粒子的坐标都是相对最大半径的比例。
 * - 配色跟随 VitePress 的明暗模式，在调用方通过 setTheme() 切换。
 * - 粒子数量按容器宽度分档，窄屏显著减量。
 * - 线条层（爆炸光芒 / 速度线 / 冲击波环）画进离屏画布，逐帧只贴图 + 重画粒子。
 * - 纹理与色带缓存全部在 destroy() 里释放，组件卸载后不残留引用。
 */

const RAMP = {
  light: [
    [240, 68, 56],
    [247, 144, 9],
    [245, 179, 1],
    [23, 178, 106],
    [47, 107, 255],
    [106, 77, 245],
    [180, 63, 208],
    [232, 69, 154],
  ],
  dark: [
    [255, 90, 79],
    [255, 154, 46],
    [255, 212, 58],
    [61, 220, 116],
    [76, 141, 255],
    [139, 108, 255],
    [213, 107, 240],
    [255, 111, 184],
  ],
}

const INK = { light: [20, 24, 31], dark: [255, 255, 255] }
const GRAD_DIR = Math.PI / 4
const RAMP_STEPS = 48
const TILT = (-9 * Math.PI) / 180
const SQUASH = 0.92
// 盘心半径相对最大半径的比例（源文件 CORE_R 172 / MAX_R 720）
const CORE = 172 / 720

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const rgbOf = (c) => `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`

function makeRng(seed) {
  let s = seed
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
}

function densityFor(width) {
  if (width < 480) return 0.3
  if (width < 820) return 0.42
  if (width < 1200) return 0.66
  return 1
}

// ---------- 几何生成：坐标一律是「相对最大半径」的比例 ----------
function buildGeometry(width) {
  const rand = makeRng(20260204)
  const between = (a, b) => a + rand() * (b - a)
  const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5

  // 主放射方向：不均匀分布，形成几条更粗的「爆裂束」
  const axes = []
  for (let i = 0; i < 26; i++) {
    axes.push({
      a: (i / 26) * Math.PI * 2 + between(-0.06, 0.06),
      heavy: i % 4 === 0,
    })
  }

  // 光芒：内宽外尖的楔形
  const rays = []
  for (let i = 0; i < 72; i++) {
    const heavy = i % 6 === 0
    rays.push({
      a: (i / 72) * Math.PI * 2 + between(-0.03, 0.03),
      r0: CORE * between(0.9, 1.06),
      r1: CORE + (heavy ? between(0.8, 1.0) : between(0.3, 0.78)),
      w: heavy ? between(9, 20) : between(3, 8),
      alpha: heavy ? between(0.17, 0.26) : between(0.08, 0.16),
    })
  }

  // 速度线：沿 26 条主轴铺开，约六成墨色、四成彩色
  const lines = []
  for (const ax of axes) {
    const n = ax.heavy ? 24 : 12
    const reach = ax.heavy ? 1.0 : between(0.6, 0.95)
    for (let i = 0; i < n; i++) {
      const t0 = 0.05 + 0.95 * Math.pow(rand(), 0.8)
      const long = rand() < 0.26
      lines.push({
        a: ax.a + gauss() * (ax.heavy ? 0.05 : 0.17),
        r: CORE * between(0.98, 1.22) + t0 * reach * 0.92,
        len: ((long ? between(80, 230) : between(14, 76)) * (0.55 + t0 * 0.9)) / 720,
        w: between(1.0, 2.8) * (ax.heavy ? 1.25 : 1),
        alpha: between(0.38, 0.88) * (1 - t0 * 0.28),
        tintK: rand(),
      })
    }
  }

  // 冲击波环：断续的椭圆弧
  const arcs = []
  const RINGS = [
    { r: CORE * 1.52, w: 1.5, alpha: 0.52, skip: 0.22, span: [0.05, 0.3] },
    { r: 0.47, w: 1.7, alpha: 0.34, skip: 0.42, span: [0.1, 0.4] },
    { r: 0.75, w: 1.3, alpha: 0.2, skip: 0.5, span: [0.18, 0.52] },
  ]
  for (const ring of RINGS) {
    let a = rand() * 0.6
    while (a < Math.PI * 2 + 0.6) {
      const span = between(ring.span[0], ring.span[1])
      if (rand() > ring.skip) {
        arcs.push({
          a0: a,
          a1: a + span,
          r: ring.r,
          w: ring.w * between(0.6, 1.35),
          alpha: ring.alpha * between(0.45, 1),
        })
      }
      a += span + between(0.02, 0.13)
    }
  }

  // 粒子：数量按宽度分档，最窄屏降到 30%
  const d = densityFor(width)

  const sparks = []
  const sparkCount = Math.round(820 * d)
  for (let i = 0; i < sparkCount; i++) {
    const ax = axes[Math.floor(rand() * axes.length)]
    sparks.push({
      a: ax.a + gauss() * 0.24,
      r0: CORE * 0.92 + Math.pow(rand(), 1.3) * 0.86,
      travel: between(40, 200) / 720,
      life: between(2.6, 6.5),
      off: rand(),
      size: between(1.2, 3.6),
      alpha: between(0.55, 1),
      tw: rand() * Math.PI * 2,
    })
  }

  const bokeh = []
  const bokehCount = Math.round(40 * d)
  for (let i = 0; i < bokehCount; i++) {
    bokeh.push({
      a: rand() * Math.PI * 2,
      r0: CORE * 1.1 + Math.pow(rand(), 0.9) * 0.82,
      travel: between(20, 72) / 720,
      life: between(7, 14),
      off: rand(),
      size: between(7, 30),
      alpha: between(0.06, 0.17),
      tw: rand() * Math.PI * 2,
    })
  }

  const dust = []
  const dustCount = Math.round(1800 * d)
  for (let i = 0; i < dustCount; i++) {
    const t = Math.pow(rand(), 1.7)
    dust.push({
      a: rand() * Math.PI * 2,
      r0: CORE * 0.75 + t * 1.05,
      travel: between(10, 62) / 720,
      life: between(4, 10),
      off: rand(),
      size: between(0.6, 1.8),
      alpha: between(0.22, 0.62) * (1 - t * 0.35),
      tw: rand() * Math.PI * 2,
      tint: rand() < 0.32,
    })
  }

  const shooters = []
  const shooterCount = Math.round(58 * d)
  for (let i = 0; i < shooterCount; i++) {
    const ax = axes[Math.floor(rand() * axes.length)]
    shooters.push({
      a: ax.a + gauss() * 0.1,
      r0: CORE * 1.05 + rand() * 0.55,
      travel: between(120, 330) / 720,
      life: between(2.2, 5),
      off: rand(),
      len: between(50, 175) / 720,
      w: between(1.0, 2.5),
      alpha: between(0.45, 0.92),
      tintK: 0.5 + rand() * 0.5,
      rgb: null,
      boost: 1,
    })
  }

  return { axes, rays, lines, arcs, sparks, bokeh, dust, shooters }
}

export function createHeroScene(canvas) {
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  const burstCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const burstCtx = burstCanvas ? burstCanvas.getContext('2d') : null

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    cx: 0,
    cy: 0,
    maxR: 240,
    dark: false,
  }

  let geometry = null
  let density = 1
  let rampCache = null
  let spriteCache = new Map()
  let sparkGroups = []
  let raf = 0
  let running = false
  let reduced = false
  let destroyed = false

  const isDark = () => state.dark
  const unitScale = () => state.maxR / 720

  function project(angle, radius) {
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius * SQUASH
    return {
      x: state.cx + x * Math.cos(TILT) - y * Math.sin(TILT),
      y: state.cy + x * Math.sin(TILT) + y * Math.cos(TILT),
    }
  }

  function dirOf(angle) {
    const p = project(angle, 1)
    const dx = p.x - state.cx
    const dy = p.y - state.cy
    const l = Math.hypot(dx, dy) || 1
    const x = dx / l
    const y = dy / l
    return { x, y, nx: -y, ny: x }
  }

  function rampRgb(angle) {
    if (!rampCache) {
      const pal = isDark() ? RAMP.dark : RAMP.light
      rampCache = []
      for (let i = 0; i < RAMP_STEPS; i++) {
        const x = (i / (RAMP_STEPS - 1)) * (pal.length - 1)
        const k = Math.min(pal.length - 2, Math.floor(x))
        const f = x - k
        const a = pal[k]
        const b = pal[k + 1]
        rampCache.push(
          `${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(
            a[2] + (b[2] - a[2]) * f,
          )}`,
        )
      }
    }
    const u = (Math.cos(angle - GRAD_DIR) + 1) / 2
    return rampCache[clamp(Math.round(u * (RAMP_STEPS - 1)), 0, RAMP_STEPS - 1)]
  }

  const inkRgb = () => rgbOf(INK[isDark() ? 'dark' : 'light'])

  function lineColor(angle, k) {
    if (k < 0.5) return { rgb: inkRgb(), boost: 1 }
    if (!isDark()) return { rgb: rampRgb(angle), boost: 1.55 }
    return { rgb: rampRgb(angle), boost: 1 }
  }

  function applyThemeColors() {
    const g = geometry
    if (!g) return
    for (const p of g.sparks) p.rgb = rampRgb(p.a)
    for (const p of g.bokeh) p.rgb = rampRgb(p.a)
    for (const p of g.dust) p.rgb = p.tint ? rampRgb(p.a) : inkRgb()
    for (const p of g.shooters) Object.assign(p, lineColor(p.a, p.tintK))

    sparkGroups = []
    const groups = new Map()
    for (const p of g.sparks) {
      let group = groups.get(p.rgb)
      if (!group) groups.set(p.rgb, (group = { rgb: p.rgb, items: [] }))
      group.items.push(p)
    }
    sparkGroups = [...groups.values()]
  }

  function glowSprite(rgb, radius) {
    const bucket = Math.max(4, Math.round(radius / 6) * 6)
    const key = rgb + '|' + bucket
    let c = spriteCache.get(key)
    if (c) return c
    const size = bucket * 2
    c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d')
    const grad = g.createRadialGradient(bucket, bucket, 0, bucket, bucket, bucket)
    grad.addColorStop(0, `rgba(${rgb},1)`)
    grad.addColorStop(0.35, `rgba(${rgb},0.55)`)
    grad.addColorStop(0.7, `rgba(${rgb},0.16)`)
    grad.addColorStop(1, `rgba(${rgb},0)`)
    g.fillStyle = grad
    g.fillRect(0, 0, size, size)
    spriteCache.set(key, c)
    return c
  }

  function blit(c, sprite, radius, x, y) {
    c.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2)
  }

  // 静态线条层：只在尺寸或主题变化时重画
  function paintBurst() {
    if (!burstCanvas || !geometry) return
    const { width, height, dpr, maxR } = state
    const stroke = clamp(unitScale(), 0.62, 1.3)
    burstCanvas.width = Math.max(1, Math.round(width * dpr))
    burstCanvas.height = Math.max(1, Math.round(height * dpr))
    const g = burstCtx
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, width, height)
    const dark = isDark()

    // 1) 爆心光晕：按角度铺一圈彩色柔光托住 logo
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const pos = project(a, CORE * maxR * 0.62)
      const radius = CORE * maxR * 0.85
      g.globalAlpha = dark ? 0.11 : 0.09
      blit(g, glowSprite(rampRgb(a), radius), radius, pos.x, pos.y)
    }
    g.globalAlpha = 1

    // 2) 光芒
    for (const p of geometry.rays) {
      const inner = project(p.a, p.r0 * maxR)
      const outer = project(p.a, p.r1 * maxR)
      const d = dirOf(p.a)
      const rgb = rampRgb(p.a)
      const grad = g.createLinearGradient(inner.x, inner.y, outer.x, outer.y)
      grad.addColorStop(0, `rgba(${rgb},0)`)
      grad.addColorStop(0.14, `rgba(${rgb},${p.alpha})`)
      grad.addColorStop(0.6, `rgba(${rgb},${p.alpha * 0.42})`)
      grad.addColorStop(1, `rgba(${rgb},0)`)
      g.fillStyle = grad
      g.beginPath()
      g.moveTo(inner.x + (d.nx * p.w * stroke) / 2, inner.y + (d.ny * p.w * stroke) / 2)
      g.lineTo(outer.x, outer.y)
      g.lineTo(inner.x - (d.nx * p.w * stroke) / 2, inner.y - (d.ny * p.w * stroke) / 2)
      g.closePath()
      g.fill()
    }

    // 3) 速度线
    for (const p of geometry.lines) {
      const inner = project(p.a, p.r * maxR)
      const outer = project(p.a, (p.r + p.len) * maxR)
      const d = dirOf(p.a)
      const mx = inner.x + (outer.x - inner.x) * 0.62
      const my = inner.y + (outer.y - inner.y) * 0.62
      const { rgb, boost } = lineColor(p.a, p.tintK)
      const alpha = Math.min(1, p.alpha * boost)
      const grad = g.createLinearGradient(inner.x, inner.y, outer.x, outer.y)
      grad.addColorStop(0, `rgba(${rgb},0)`)
      grad.addColorStop(0.62, `rgba(${rgb},${alpha})`)
      grad.addColorStop(1, `rgba(${rgb},${alpha * 0.85})`)
      g.fillStyle = grad
      g.beginPath()
      g.moveTo(inner.x, inner.y)
      g.lineTo(mx + (d.nx * p.w * stroke) / 2, my + (d.ny * p.w * stroke) / 2)
      g.lineTo(outer.x, outer.y)
      g.lineTo(mx - (d.nx * p.w * stroke) / 2, my - (d.ny * p.w * stroke) / 2)
      g.closePath()
      g.fill()
    }

    // 4) 冲击波环
    g.lineCap = 'round'
    for (const p of geometry.arcs) {
      const mid = (p.a0 + p.a1) / 2
      const { rgb, boost } = lineColor(mid, 0.6)
      g.strokeStyle = `rgba(${rgb},${Math.min(1, p.alpha * boost)})`
      g.lineWidth = p.w * stroke
      g.beginPath()
      const steps = Math.max(4, Math.ceil((p.a1 - p.a0) / 0.04))
      for (let i = 0; i <= steps; i++) {
        const a = p.a0 + (p.a1 - p.a0) * (i / steps)
        const pos = project(a, p.r * maxR * (1 + 0.035 * Math.sin(a * 3.1 + 1.7)))
        if (i) g.lineTo(pos.x, pos.y)
        else g.moveTo(pos.x, pos.y)
      }
      g.stroke()
    }
    g.globalAlpha = 1
  }

  function draw(time) {
    if (!geometry) return
    const { width, height, dpr, maxR } = state
    const stroke = clamp(unitScale(), 0.68, 1.25)
    const part = clamp(unitScale(), 0.8, 1.25)
    const dark = isDark()
    const t = reduced ? 0 : time / 1000
    const ink = inkRgb()

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1

    if (burstCanvas) ctx.drawImage(burstCanvas, 0, 0, width, height)

    // 1) 尘埃
    for (const p of geometry.dust) {
      const ph = (t / p.life + p.off) % 1
      const pos = project(p.a, (p.r0 + p.travel * ph) * maxR)
      const twinkle = 0.72 + 0.28 * Math.sin(t * 2.1 + p.tw)
      ctx.globalAlpha = Math.min(1, p.alpha * (0.35 + 0.65 * Math.sin(ph * Math.PI)) * twinkle)
      ctx.fillStyle = `rgb(${p.rgb})`
      ctx.fillRect(pos.x, pos.y, p.size * part, p.size * part)
    }

    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'

    // 2) 火星
    for (const group of sparkGroups) {
      ctx.fillStyle = `rgb(${group.rgb})`
      for (const p of group.items) {
        const ph = (t / p.life + p.off) % 1
        const pos = project(p.a, (p.r0 + p.travel * ph) * maxR)
        const twinkle = 0.7 + 0.3 * Math.sin(t * 3.2 + p.tw)
        ctx.globalAlpha = Math.min(1, p.alpha * Math.sin(ph * Math.PI) * twinkle)
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, p.size * part, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 3) 光斑
    for (const p of geometry.bokeh) {
      const ph = (t / p.life + p.off) % 1
      const pos = project(p.a, (p.r0 + p.travel * ph) * maxR)
      ctx.globalAlpha = Math.max(0, p.alpha * Math.sin(ph * Math.PI) * (0.8 + 0.2 * Math.sin(t * 0.9 + p.tw)))
      blit(ctx, glowSprite(p.rgb, p.size * part), p.size * part, pos.x, pos.y)
    }

    // 4) 流星线
    ctx.lineCap = 'round'
    for (const p of geometry.shooters) {
      const ph = (t / p.life + p.off) % 1
      const head = (p.r0 + p.travel * ph) * maxR
      const tail = Math.max(CORE * 0.96 * maxR, head - p.len * maxR)
      const a = project(p.a, tail)
      const b = project(p.a, head)
      const rgb = p.rgb
      const alpha = Math.min(1, p.alpha * Math.sin(ph * Math.PI))
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
      grad.addColorStop(0, `rgba(${rgb},0)`)
      grad.addColorStop(1, `rgba(${rgb},${alpha})`)
      ctx.globalAlpha = 1
      ctx.strokeStyle = grad
      ctx.lineWidth = p.w * stroke
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()

      ctx.globalAlpha = Math.min(1, alpha * 1.2)
      ctx.fillStyle = `rgb(${rgb})`
      ctx.beginPath()
      ctx.arc(b.x, b.y, p.w * 0.9 * stroke, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  function rebuild() {
    density = densityFor(state.width)
    geometry = buildGeometry(state.width)
    spriteCache.clear()
    rampCache = null
    applyThemeColors()
    paintBurst()
    draw(reduced ? 0 : performance.now())
  }
  function loop(now) {
    draw(now)
    raf = requestAnimationFrame(loop)
  }

  function start() {
    if (destroyed || running) return
    if (reduced) {
      draw(0)
      return
    }
    running = true
    raf = requestAnimationFrame(loop)
  }

  function stop() {
    running = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  return {
    resize(width, height, cx, cy, maxR) {
      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2)
      const sizeChanged = Math.round(width) !== Math.round(state.width) || Math.round(height) !== Math.round(state.height)
      const dprChanged = dpr !== state.dpr
      state.width = Math.round(width)
      state.height = Math.round(height)
      state.cx = cx
      state.cy = cy
      state.maxR = maxR
      state.dpr = dpr

      canvas.width = Math.max(1, Math.round(state.width * dpr))
      canvas.height = Math.max(1, Math.round(state.height * dpr))
      canvas.style.width = state.width + 'px'
      canvas.style.height = state.height + 'px'

      const nextDensity = densityFor(state.width)
      if (!geometry || sizeChanged || dprChanged || nextDensity !== density) {
        rebuild()
      } else {
        paintBurst()
        draw(reduced ? 0 : performance.now())
      }
    },

    setTheme(dark) {
      if (state.dark === dark) return
      state.dark = dark
      if (!geometry) return
      spriteCache.clear()
      rampCache = null
      applyThemeColors()
      paintBurst()
      if (!running) draw(reduced ? 0 : performance.now())
    },

    setReducedMotion(value) {
      reduced = !!value
      if (reduced) {
        stop()
        draw(0)
      } else if (!running) {
        start()
      }
    },

    start,
    stop,

    destroy() {
      destroyed = true
      stop()
      geometry = null
      spriteCache.clear()
      rampCache = null
      sparkGroups = []
    },
  }
}
