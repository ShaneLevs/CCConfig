<script setup>
/**
 * 落地页 Hero。
 *
 * 宽屏分两栏：左边是产品名、定位句、两个动作；右边是「一个窗口 + 十五个 CLI」的盘面
 * （Canvas 画爆裂光线，15 个应用图标用 DOM img 绕 logo 排布，方便悬停与读屏）。
 * 窄屏改为上下排列，盘面缩小居中。
 *
 * Canvas / matchMedia / rAF 全部在 onMounted 里创建，卸载时释放；
 * 滚出视口与页面隐藏时暂停逐帧绘制，prefers-reduced-motion 下只画一帧。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { agents, landingContent } from './content.js'
import { computeHeroLayout, COMPACT_BREAKPOINT } from './hero/layout.js'
import { createHeroScene } from './hero/scene.js'
import GlyphIcon from './components/GlyphIcon.vue'

const { isDark, lang } = useData()
const content = computed(() => landingContent(lang.value))
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

const stage = ref(null)
const canvas = ref(null)

const size = ref({ width: 560, height: 500 })
const layout = computed(() => computeHeroLayout(size.value.width, size.value.height))
// 分栏由视口决定：盘面自身的宽度会随分栏变化，用它判断会形成循环依赖
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const compact = computed(() => viewportWidth.value < COMPACT_BREAKPOINT)

function onViewportResize() {
  viewportWidth.value = window.innerWidth
}

const icons = computed(() =>
  layout.value.icons.map((icon) => {
    const meta = agents[icon.index]
    return {
      id: meta.id,
      name: meta.name,
      src: meta.icon,
      round: !!meta.round,
      x: icon.x,
      y: icon.y,
      size: icon.size,
      tilt: icon.tilt,
    }
  }),
)

// 中心 logo 随盘面缩放，并受最近图标的空位限制
const logoSize = computed(() =>
  Math.round(clamp(Math.min(layout.value.maxR * 0.46, layout.value.innerClear * 1.55), 48, 190)),
)

const stageStyle = computed(() => ({ '--ad-logo': logoSize.value + 'px' }))

const iconStyle = (icon) => ({
  '--ad-x': icon.x + 'px',
  '--ad-y': icon.y + 'px',
  '--ad-tilt': icon.tilt + 'deg',
  '--ad-size': icon.size + 'px',
})

let scene = null
let resizeObserver = null
let motionQuery = null
let onMotionChange = null
let onVisibility = null
let intersection = null
let visible = true

function measure() {
  const el = stage.value
  if (!el || !scene) return
  const rect = el.getBoundingClientRect()
  const width = Math.max(1, Math.round(rect.width))
  const height = Math.max(1, Math.round(rect.height))
  if (width !== size.value.width || height !== size.value.height) {
    size.value = { width, height }
  }
  const next = computeHeroLayout(width, height)
  scene.resize(width, height, next.cx, next.cy, next.maxR)
}

function syncPlayback() {
  if (!scene) return
  if (visible && !document.hidden) scene.start()
  else scene.stop()
}

onMounted(() => {
  if (!canvas.value) return
  scene = createHeroScene(canvas.value)
  if (!scene) return

  scene.setTheme(!!isDark.value)

  motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const applyMotion = () => {
    scene?.setReducedMotion(!!motionQuery?.matches)
    syncPlayback()
  }
  applyMotion()
  if (motionQuery?.addEventListener) {
    onMotionChange = applyMotion
    motionQuery.addEventListener('change', onMotionChange)
  }

  measure()
  syncPlayback()

  window.addEventListener('resize', onViewportResize)

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => measure())
    resizeObserver.observe(stage.value)
  } else {
    window.addEventListener('resize', measure)
  }

  if (typeof IntersectionObserver !== 'undefined') {
    intersection = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting)
        syncPlayback()
      },
      { rootMargin: '120px' },
    )
    intersection.observe(stage.value)
  }

  onVisibility = () => syncPlayback()
  document.addEventListener('visibilitychange', onVisibility)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onViewportResize)
  if (motionQuery?.removeEventListener && onMotionChange) {
    motionQuery.removeEventListener('change', onMotionChange)
  }
  if (resizeObserver) resizeObserver.disconnect()
  else window.removeEventListener('resize', measure)
  if (intersection) intersection.disconnect()
  if (onVisibility) document.removeEventListener('visibilitychange', onVisibility)
  scene?.destroy()
  scene = null
})

watch(isDark, (dark) => {
  scene?.setTheme(!!dark)
})

const asset = (path) => withBase('/' + path)
</script>

<template>
  <section class="ad-hero" :class="{ 'is-compact': compact }">
    <div class="ad-hero__copy">
      <h1 class="ad-hero__title">{{ content.brand.name }}</h1>
      <p class="ad-hero__tagline">{{ content.brand.tagline }}</p>
      <p class="ad-hero__lead">{{ content.hero.lead }}</p>

      <div class="ad-hero__actions">
        <a class="ad-btn ad-btn--primary" :href="content.hero.primary.href" target="_blank" rel="noreferrer">
          <GlyphIcon name="download" :size="17" />
          <span>{{ content.hero.primary.label }}</span>
        </a>
        <a class="ad-btn ad-btn--ghost" :href="withBase(content.hero.secondary.href)">
          <GlyphIcon name="book" :size="17" />
          <span>{{ content.hero.secondary.label }}</span>
        </a>
      </div>

      <ul class="ad-hero__facts">
        <li v-for="fact in content.hero.facts" :key="fact">{{ fact }}</li>
      </ul>
    </div>

    <div
      ref="stage"
      class="ad-hero__stage"
      data-agent-stage
      :style="stageStyle"
      role="img"
      :aria-label="`${content.hero.ringLabel}: ${agents.map((a) => a.name).join(content.hero.listSeparator)}`"
    >
      <canvas ref="canvas" class="ad-hero__canvas" aria-hidden="true" />

      <div class="ad-hero__icons" aria-hidden="true">
        <div
          v-for="icon in icons"
          :key="icon.id"
          class="ad-hero__agent"
          :class="{ 'is-round': icon.round }"
          :style="iconStyle(icon)"
          :title="icon.name"
        >
          <img :src="asset(icon.src)" alt="" loading="eager" decoding="async" />
        </div>
      </div>

      <div class="ad-hero__lockup" aria-hidden="true">
        <img
          class="ad-hero__logo"
          :src="asset(content.brand.logo)"
          alt=""
          width="300"
          height="300"
          fetchpriority="high"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.ad-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 32px;
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 72px 24px 88px;
}

.ad-hero__copy {
  max-width: 480px;
}

.ad-hero__title {
  margin: 0;
  font-size: clamp(38px, 5vw, 56px);
  line-height: 1.04;
  font-weight: 680;
  letter-spacing: -0.032em;
  color: var(--ad-text-1);
}

.ad-hero__tagline {
  margin: 12px 0 0;
  font-size: clamp(16px, 1.8vw, 19px);
  line-height: 1.45;
  font-weight: 550;
  color: var(--ad-text-2);
}

.ad-hero__lead {
  margin: 20px 0 0;
  font-size: 15.5px;
  line-height: 1.72;
  color: var(--ad-text-2);
}

.ad-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 28px;
}

.ad-hero__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin: 22px 0 0;
  padding: 0;
  list-style: none;
  font-size: 12.5px;
  color: var(--ad-text-3);
}

.ad-hero__stage {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  max-height: 520px;
  justify-self: end;
  isolation: isolate;
}

.ad-hero__canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  opacity: 0.92;
  pointer-events: none;
}

.ad-hero__icons {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.ad-hero__agent {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--ad-size);
  height: var(--ad-size);
  transform: translate(-50%, -50%) translate(var(--ad-x), var(--ad-y)) rotate(var(--ad-tilt))
    scale(var(--ad-scale, 1));
  transition: transform 180ms ease-out;
  pointer-events: auto;
}

.ad-hero__agent:hover {
  --ad-scale: 1.14;
  z-index: 3;
}

.ad-hero__agent img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.ad-hero__agent.is-round img {
  border-radius: 23%;
}

.ad-hero__lockup {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.ad-hero__logo {
  display: block;
  width: var(--ad-logo);
  height: var(--ad-logo);
  filter: drop-shadow(0 12px 24px rgba(16, 24, 40, 0.18));
}

/* 窄屏：上下排列，盘面居中且不再抢首屏 */
.ad-hero.is-compact {
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
  padding: 40px 20px 56px;
  justify-items: start;
}

.ad-hero.is-compact .ad-hero__copy {
  max-width: 560px;
}

.ad-hero.is-compact .ad-hero__stage {
  justify-self: center;
  width: min(100%, 420px);
  aspect-ratio: 1 / 1;
}

@media (max-width: 600px) {
  .ad-hero__actions {
    width: 100%;
    flex-direction: column;
  }

  .ad-hero__actions .ad-btn {
    width: 100%;
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ad-hero__agent {
    transition: none;
  }
}
</style>
