/**
 * Hero 盘面的 Canvas 背景。
 *
 * 只画三样东西：中心的一圈彩色柔光（取 logo 的彩虹色带，低透明度）、
 * 两道断开的发丝环、以及极慢漂移的尘埃。没有爆裂光束，也没有高速粒子——
 * 盘面上的十五个图标才是主体，背景只负责把视线收到中心。
 *
 * 坐标都是相对盘面半径的比例，尺寸变化时重算；
 * 几何由固定种子生成，同一尺寸下每次渲染完全一致。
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
const RAMP_STEPS = 40
const CORE = 0.3

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const rgbOf = (c) => `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`

function makeRng(seed) {
  let s = seed
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
}

function densityFor(width) {
  if (width < 360) return 0.5
  if (width < 520) return 0.7
  return 1
}

function buildGeometry(width) {
  const rand = makeRng(20260204)
  const between = (a, b) => a + rand() * (b - a)
  const d = densityFor(width)

  // 柔光：围着爆心铺一圈色块，色相沿圆周走完 logo 的整条色带
  const glows = []
  for (let i = 0; i < 16; i++) {
    glows.push({
      a: (i / 16) * Math.PI * 2,
      offset: CORE * between(0.5, 0.78),
      radius: CORE * between(0.7, 0.95),
      // 白底上要更浓一点才看得出来；深色底本来就压得住，保持克制
      alpha: between(0.1, 0.16),
    })
  }

  // 发丝环：断续的圆，半径在核心外侧一点
  const arcs = []
  const RINGS = [
    { r: CORE * 1.34, w: 1.1, alpha: 0.34, skip: 0.3, span: [0.05, 0.26] },
    { r: 0.62, w: 0.9, alpha: 0.16, skip: 0.55, span: [0.12, 0.4] },
  ]
  for (const ring of RINGS) {
    let a = rand() * 0.6
    while (a < Math.PI * 2 + 0.6) {
      const span = between(ring.span[0], ring.span[1])
      if (rand() > ring.skip) {
        arcs.push({ a0: a, a1: a + span, r: ring.r, w: ring.w, alpha: ring.alpha * between(0.6, 1) })
      }
      a += span + between(0.02, 0.12)
    }
  }

  // 尘埃：缓慢外扩的小点，越靠外越淡
  const dust = []
  const dustCount = Math.round(150 * d)
  for (let i = 0; i < dustCount; i++) {
    const t = Math.pow(rand(), 1.6)
    dust.push({
      a: rand() * Math.PI * 2,
      r0: CORE * 0.65 + t * 0.98,
      travel: between(8, 44) / 720,
      life: between(9, 18),
      off: rand(),
      size: between(0.7, 1.7),
      alpha: between(0.14, 0.4) * (1 - t * 0.4),
      tw: rand() * Math.PI * 2,
      tint: rand() < 0.28,
    })
  }

  return { glows, arcs, dust }
}

export function createHeroScene(canvas) {
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  const glowCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const glowCtx = glowCanvas ? glowCanvas.getContext('2d') : null

  const state = { width: 0, height: 0, dpr: 1, cx: 0, cy: 0, maxR: 240, dark: false }

  let geometry = null
  let rampCache = null
  let spriteCache = new Map()
  let dustGroups = []
  let raf = 0
  let running = false
  let reduced = false
  let destroyed = false

  const isDark = () => state.dark
  const unitScale = () => state.maxR / 720

  function project(angle, radius) {
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    return { x: state.cx + x, y: state.cy + y }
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

  function applyThemeColors() {
    const g = geometry
    if (!g) return
    for (const p of g.dust) p.rgb = p.tint ? rampRgb(p.a) : inkRgb()

    dustGroups = []
    const groups = new Map()
    for (const p of g.dust) {
      let group = groups.get(p.rgb)
      if (!group) groups.set(p.rgb, (group = { rgb: p.rgb, items: [] }))
      group.items.push(p)
    }
    dustGroups = [...groups.values()]
  }

  function glowSprite(rgb, radius) {
    const bucket = Math.max(4, Math.round(radius / 8) * 8)
    const key = rgb + '|' + bucket
    let c = spriteCache.get(key)
    if (c) return c
    const size = bucket * 2
    c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d')
    const grad = g.createRadialGradient(bucket, bucket, 0, bucket, bucket, bucket)
    grad.addColorStop(0, `rgba(${rgb},1)`)
    grad.addColorStop(0.4, `rgba(${rgb},0.5)`)
    grad.addColorStop(0.75, `rgba(${rgb},0.12)`)
    grad.addColorStop(1, `rgba(${rgb},0)`)
    g.fillStyle = grad
    g.fillRect(0, 0, size, size)
    spriteCache.set(key, c)
    return c
  }

  // 静态层：柔光与发丝环，只在尺寸或主题变化时重画
  function paintGlow() {
    if (!glowCanvas || !geometry) return
    const { width, height, dpr, maxR } = state
    const stroke = clamp(unitScale() * 1.6, 0.8, 1.5)
    glowCanvas.width = Math.max(1, Math.round(width * dpr))
    glowCanvas.height = Math.max(1, Math.round(height * dpr))
    const g = glowCtx
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, width, height)

    for (const p of geometry.glows) {
      const pos = project(p.a, p.offset * maxR)
      const radius = p.radius * maxR
      g.globalAlpha = isDark() ? p.alpha * 0.8 : p.alpha
      const sprite = glowSprite(rampRgb(p.a), radius)
      g.drawImage(sprite, pos.x - radius, pos.y - radius, radius * 2, radius * 2)
    }
    g.globalAlpha = 1

    g.lineCap = 'round'
    for (const p of geometry.arcs) {
      g.strokeStyle = `rgba(${inkRgb()},${p.alpha * (isDark() ? 1.5 : 1)})`
      g.lineWidth = p.w * stroke
      g.beginPath()
      const steps = Math.max(4, Math.ceil((p.a1 - p.a0) / 0.04))
      for (let i = 0; i <= steps; i++) {
        const a = p.a0 + (p.a1 - p.a0) * (i / steps)
        const pos = project(a, p.r * maxR)
        if (i) g.lineTo(pos.x, pos.y)
        else g.moveTo(pos.x, pos.y)
      }
      g.stroke()
    }
  }

  function draw(time) {
    if (!geometry) return
    const { width, height, dpr, maxR } = state
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1

    if (glowCanvas) ctx.drawImage(glowCanvas, 0, 0, width, height)

    const t = reduced ? 0 : time / 1000
    for (const group of dustGroups) {
      ctx.fillStyle = `rgb(${group.rgb})`
      for (const p of group.items) {
        const ph = (t / p.life + p.off) % 1
        const pos = project(p.a, (p.r0 + p.travel * ph) * maxR)
        const fade = Math.sin(ph * Math.PI)
        ctx.globalAlpha = Math.max(0, p.alpha * fade * (0.7 + 0.3 * Math.sin(t * 0.9 + p.tw)))
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, p.size, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
  }

  function rebuild() {
    geometry = buildGeometry(state.width)
    spriteCache.clear()
    rampCache = null
    applyThemeColors()
    paintGlow()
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
      const sizeChanged =
        Math.round(width) !== Math.round(state.width) || Math.round(height) !== Math.round(state.height)
      const dprChanged = dpr !== state.dpr
      const densityChanged = densityFor(Math.round(width)) !== densityFor(state.width)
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

      if (!geometry || sizeChanged || dprChanged || densityChanged) rebuild()
      else {
        paintGlow()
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
      paintGlow()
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
      dustGroups = []
    },
  }
}
