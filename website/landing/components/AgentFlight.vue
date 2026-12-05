<script setup>
/**
 * Hero 环形图标 → 「支持的应用」一行的滚动联动画。
 *
 * 首屏盘面里的十五个图标在这里统一绘制（固定在视口上的浮层），位置由滚动进度决定：
 * 进度 0 时与 HeroStage 计算出的环形坐标重合，进度 1 时落在下方网格图片的实际
 * 位置与尺寸上。两端坐标都取自文档坐标，滚动时只减去 scrollY，
 * 所以图标贴着页面内容移动，而不是脱离内容自己飘。
 *
 * 静态副本（盘面图标、网格图标与名称）在联动启用后隐藏，由本层接管；
 * 禁用 JS 或开启「减少动态效果」时静态图标保持原样。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { agents } from '../content.js'
import { computeHeroLayout } from '../hero/layout.js'

const active = ref(false)
const ready = ref(false)
const layer = ref(null)

const clamp01 = (v) => Math.min(1, Math.max(0, v))
// 先快后慢：图标要越过中间那段落标题，不能在那里停太久；末尾收进网格时再放缓
const easeOut = (t) => 1 - (1 - t) ** 3

let rootEl = null
let stageEl = null
let gridEl = null
let els = []
let ring = null
let stageCenter = null
let targets = []
let startScroll = 0
let endScroll = 1
let frame = 0
let resizeObserver = null
let motionQuery = null
let onMotionChange = null

function docRect(el) {
  const r = el.getBoundingClientRect()
  return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height }
}

function measure() {
  if (!stageEl || !gridEl) return
  const stage = docRect(stageEl)
  if (stage.w < 2 || stage.h < 2) return

  const width = Math.round(stage.w)
  const height = Math.round(stage.h)
  ring = computeHeroLayout(width, height).icons
  stageCenter = { x: stage.x + width / 2, y: stage.y + height / 2 }

  const images = [...gridEl.querySelectorAll('img')]
  if (images.length !== agents.length) return
  targets = images.map((img) => {
    const r = docRect(img)
    return { x: r.x + r.w / 2, y: r.y + r.h / 2, size: Math.min(r.w, r.h) }
  })

  const vh = window.innerHeight
  const gridTop = Math.min(...targets.map((t) => t.y - t.size / 2))
  // 盘面底部升到视口 78% 处才开始起飞：此前图标跟着盘面一起被页面带走
  const stageBottom = stage.y + stage.h
  startScroll = Math.max(0, stageBottom - vh * 0.78)
  // 网格行升到视口 60% 处收尾，落点停在标题行下方
  endScroll = Math.max(startScroll + 160, gridTop - vh * 0.6)
}

function render() {
  if (!stageCenter || !targets.length || els.length !== targets.length) return
  const scroll = window.scrollY
  const raw = clamp01((scroll - startScroll) / Math.max(1, endScroll - startScroll))
  const step = 0.008
  const span = 1 - step * (targets.length - 1)

  for (let i = 0; i < els.length; i++) {
    const icon = ring[i]
    const target = targets[i]
    const e = easeOut(clamp01((raw - step * i) / span))
    const size = icon.size + (target.size - icon.size) * e
    // 起点在盘面里（文档坐标，随滚动上移），终点是网格图片的视口坐标
    const x0 = stageCenter.x + icon.x
    const y0 = stageCenter.y + icon.y - scroll
    const x1 = target.x
    const y1 = target.y - scroll
    const x = x0 + (x1 - x0) * e
    const y = y0 + (y1 - y0) * e
    const el = els[i]
    // 盒子直接取当前边长：悬停命中区跟图标一样大，不会盖住相邻图标
    el.style.width = size + 'px'
    el.style.height = size + 'px'
    el.style.transform =
      `translate3d(${x - size / 2}px, ${y - size / 2}px, 0) rotate(${icon.tilt * (1 - e)}deg)`
  }

  // 静态图标在本层画出第一帧后再隐藏，避免交接时闪一下
  if (!ready.value) {
    ready.value = true
    rootEl?.classList.add('is-agent-flight')
  }
}

function schedule() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    render()
  })
}

function remeasure() {
  measure()
  schedule()
}

function stopFlight() {
  if (rootEl) rootEl.classList.remove('is-agent-flight')
  active.value = false
  ready.value = false
  els = []
}

onMounted(async () => {
  motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  if (motionQuery?.matches) return

  rootEl = document.querySelector('.ad-landing')
  stageEl = rootEl?.querySelector('[data-agent-stage]')
  gridEl = rootEl?.querySelector('[data-agent-grid]')
  if (!rootEl || !stageEl || !gridEl) return

  active.value = true
  await new Promise((resolve) => requestAnimationFrame(resolve))
  if (!active.value || !layer.value) return
  els = [...layer.value.querySelectorAll('.ad-flight__item')]
  if (els.length !== agents.length) {
    stopFlight()
    return
  }

  remeasure()

  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', remeasure, { passive: true })

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(remeasure)
    resizeObserver.observe(stageEl)
    resizeObserver.observe(gridEl)
  }
  // 字体替换会改变标题高度，进而挪动网格位置
  document.fonts?.ready?.then(remeasure).catch(() => {})

  const onMotion = () => {
    if (!motionQuery?.matches) return
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', remeasure)
    stopFlight()
  }
  onMotionChange = onMotion
  motionQuery?.addEventListener?.('change', onMotion)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', remeasure)
  resizeObserver?.disconnect()
  if (motionQuery?.removeEventListener && onMotionChange) {
    motionQuery.removeEventListener('change', onMotionChange)
  }
  if (frame) cancelAnimationFrame(frame)
  stopFlight()
})

const asset = (path) => withBase('/' + path)
</script>

<template>
  <Teleport to="body">
    <div v-if="active" ref="layer" class="ad-flight" :class="{ 'is-ready': ready }">
      <div
        v-for="agent in agents"
        :key="agent.id"
        class="ad-flight__item"
        :title="agent.name"
        aria-hidden="true"
      >
        <img
          data-flight-icon
          :src="asset(agent.icon)"
          alt=""
          :class="{ 'is-round': agent.round }"
          decoding="async"
        />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ad-flight {
  position: fixed;
  inset: 0;
  z-index: 25;
  pointer-events: none;
  opacity: 0;
}

.ad-flight.is-ready {
  opacity: 1;
}

.ad-flight__item {
  position: absolute;
  top: 0;
  left: 0;
  width: 100px;
  height: 100px;
  transform-origin: 50% 50%;
  will-change: transform;
  pointer-events: auto;
}

.ad-flight__item img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transition: transform 180ms ease-out;
}

.ad-flight__item:hover {
  z-index: 1;
}

.ad-flight__item:hover img {
  transform: scale(1.14);
}

.ad-flight__item img.is-round {
  border-radius: 23%;
}

@media (prefers-reduced-motion: reduce) {
  .ad-flight__item img {
    transition: none;
  }
}
</style>
