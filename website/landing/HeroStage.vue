<script setup>
/**
 * 落地页 Hero：爆炸盘面（原型为早期废弃的 design/hero.html）。
 * - Canvas 只画线条与粒子；15 个 agent 图标用 DOM img，方便 hover 显示名称。
 * - 盘面坐标来自 content.js 的极坐标（angle / r），半径按容器尺寸重算。
 * - 宽屏把「logo + 产品名 + 副标题」放在盘心；窄屏盘心只留 logo，文字移到圆盘下方，
 *   避免两侧图标压到文字。
 * - 配色跟随 VitePress 的 isDark；Canvas / matchMedia / rAF 全部在 onMounted 里创建。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { agents, landingContent } from './content.js'
import { computeHeroLayout } from './hero/layout.js'
import { createHeroScene } from './hero/scene.js'
import GlyphIcon from './components/GlyphIcon.vue'

const { isDark, lang } = useData()
const content = computed(() => landingContent(lang.value))
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

const AGENT_BY_ID = new Map(agents.map((agent) => [agent.id, agent]))

const stage = ref(null)
const canvas = ref(null)

const size = ref({ width: 1200, height: 560 })
const layout = computed(() => computeHeroLayout(size.value.width, size.value.height))
const compact = computed(() => layout.value.compact)

const icons = computed(() =>
  layout.value.icons
    .map((icon) => {
      const meta = AGENT_BY_ID.get(icon.id)
      if (!meta) return null
      return {
        id: icon.id,
        name: meta.name,
        src: meta.icon,
        round: !!meta.round,
        x: icon.x,
        y: icon.y,
        size: icon.size,
        tilt: icon.tilt,
      }
    })
    .filter(Boolean),
)

// 中心锁标随盘面缩放：k=1 对应原型画布的 1600×900 尺寸。
// logo 另受内圈空位限制，避免和最近的图标咬在一起。
const lockup = computed(() => {
  const k = clamp(layout.value.maxR / 720, 0.3, 0.8)
  const byClear = layout.value.innerClear * 1.35
  return {
    logo: Math.round(clamp(Math.min(240 * k, byClear), 52, 200)),
    word: Math.max(compact.value ? 27 : 30, Math.round(58 * k)),
    tagline: Math.max(12.5, Math.round(17.5 * k)),
  }
})

const stageStyle = computed(() => ({
  '--ad-logo': lockup.value.logo + 'px',
  '--ad-word': lockup.value.word + 'px',
  '--ad-tagline': lockup.value.tagline + 'px',
}))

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

  // ResizeObserver 覆盖样式变化（字体加载、窗口宽度、方向切换）
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => measure())
    resizeObserver.observe(stage.value)
  } else {
    window.addEventListener('resize', measure)
  }

  // 滚出视口即暂停逐帧绘制，避免离开首屏后仍在跑 rAF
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
    <div class="ad-hero__intro">
      <h1 class="ad-hero__wordmark ad-hero__wordmark--solo">{{ content.brand.name }}</h1>
      <p class="ad-hero__tagline ad-hero__tagline--solo">{{ content.brand.tagline }}</p>
    </div>

    <div ref="stage" class="ad-hero__stage" :style="stageStyle">
      <canvas ref="canvas" class="ad-hero__canvas" aria-hidden="true" />

      <div class="ad-hero__icons">
        <div
          v-for="icon in icons"
          :key="icon.id"
          class="ad-hero__agent"
          :class="{ 'is-round': icon.round }"
          :style="iconStyle(icon)"
          :title="icon.name"
        >
          <img :src="asset(icon.src)" :alt="icon.name" loading="lazy" decoding="async" />
          <span class="ad-hero__agent-label">{{ icon.name }}</span>
        </div>
      </div>

      <div class="ad-hero__lockup">
        <img
          class="ad-hero__logo"
          :src="asset(content.brand.logo)"
          :alt="content.brand.name"
          width="240"
          height="240"
          fetchpriority="high"
        />
        <p class="ad-hero__lockup-name">{{ content.brand.name }}</p>
        <p class="ad-hero__lockup-tagline">{{ content.brand.tagline }}</p>
      </div>
    </div>

    <div class="ad-hero__copy">
      <p class="ad-hero__lead">{{ content.hero.lead }}</p>
      <div class="ad-hero__actions">
        <a class="ad-btn ad-btn--primary" :href="content.hero.primary.href" target="_blank" rel="noreferrer">
          <GlyphIcon name="download" :size="18" />
          <span>{{ content.hero.primary.label }}</span>
        </a>
        <a class="ad-btn ad-btn--ghost" :href="withBase(content.hero.secondary.href)">
          <GlyphIcon name="book" :size="18" />
          <span>{{ content.hero.secondary.label }}</span>
        </a>
      </div>
      <ul class="ad-hero__meta">
        <li v-for="item in content.hero.meta" :key="item">
          <GlyphIcon name="check" :size="15" />
          <span>{{ item }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.ad-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40px 24px 72px;
}

/* 页首标题：盘心已有一份，这里用完整 h1 供屏幕阅读器与搜索结果 */
.ad-hero__intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 720px;
  text-align: center;
}

.ad-hero__wordmark {
  margin: 0;
  font-size: clamp(30px, 4.4vw, 44px);
  line-height: 1.06;
  font-weight: 700;
  letter-spacing: -0.026em;
  color: var(--vp-c-text-1);
}

.ad-hero__tagline {
  margin: 0;
  font-size: clamp(13px, 1.5vw, 15.5px);
  line-height: 1.5;
  font-weight: 500;
  letter-spacing: 0.16em;
  color: var(--vp-c-text-2);
}

/* 宽屏：页面标题只在视觉上隐藏，盘心那份才是视觉主体 */
.ad-hero:not(.is-compact) .ad-hero__intro {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.ad-hero__stage {
  position: relative;
  width: 100%;
  max-width: 1240px;
  height: clamp(430px, 68vh, 660px);
  margin: 0 auto;
  isolation: isolate;
}

.ad-hero__canvas {
  position: absolute;
  inset: 0;
  display: block;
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
  transition: transform 240ms cubic-bezier(0.2, 0.8, 0.3, 1.15);
  filter: drop-shadow(0 8px 16px rgba(16, 24, 40, 0.16));
  pointer-events: auto;
  will-change: transform;
}

.ad-hero__agent:hover,
.ad-hero__agent:focus-within {
  --ad-scale: 1.12;
  z-index: 6;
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

.ad-hero__agent-label {
  position: absolute;
  left: 50%;
  bottom: -28px;
  transform: translate(-50%, -4px);
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(16, 20, 28, 0.9);
  color: #fff;
  font-size: 11.5px;
  line-height: 1.35;
  letter-spacing: 0.02em;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 170ms ease, transform 170ms ease;
}

.ad-hero__agent:hover .ad-hero__agent-label,
.ad-hero__agent:focus-within .ad-hero__agent-label {
  opacity: 1;
  transform: translate(-50%, 0);
}

.ad-hero__lockup {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate(-50%, -50%);
  text-align: center;
  pointer-events: none;
}

.ad-hero__logo {
  width: var(--ad-logo);
  height: var(--ad-logo);
  filter: drop-shadow(0 16px 30px rgba(16, 24, 40, 0.24));
}

.ad-hero__lockup-name {
  margin: 18px 0 0;
  font-size: var(--ad-word);
  line-height: 1;
  font-weight: 700;
  letter-spacing: -0.024em;
  color: var(--vp-c-text-1);
}

.ad-hero__lockup-tagline {
  margin: 12px 0 0;
  font-size: var(--ad-tagline);
  line-height: 1.5;
  font-weight: 500;
  letter-spacing: 0.14em;
  color: var(--vp-c-text-2);
  white-space: nowrap;
}

.ad-hero__copy {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 22px;
  width: 100%;
  max-width: 680px;
  margin-top: -24px;
  text-align: center;
}

.ad-hero__lead {
  margin: 0;
  font-size: 16px;
  line-height: 1.78;
  color: var(--vp-c-text-2);
}

.ad-hero__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.ad-hero__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 20px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
  color: var(--vp-c-text-3);
}

.ad-hero__meta li {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* 紧凑档：盘心只留 logo，产品名与副标题回到圆盘上方 */
.ad-hero.is-compact {
  padding: 28px 16px 56px;
}

.ad-hero.is-compact .ad-hero__intro {
  gap: 8px;
  margin-bottom: 4px;
}

.ad-hero.is-compact .ad-hero__stage {
  height: clamp(300px, 46vh, 420px);
  max-width: 560px;
}

.ad-hero.is-compact .ad-hero__lockup-name,
.ad-hero.is-compact .ad-hero__lockup-tagline {
  display: none;
}

.ad-hero.is-compact .ad-hero__agent-label {
  display: none;
}

.ad-hero.is-compact .ad-hero__copy {
  gap: 18px;
  margin-top: 8px;
}

.ad-hero.is-compact .ad-hero__lead {
  font-size: 15px;
}

@media (max-width: 639px) {
  .ad-hero__stage {
    height: clamp(290px, 44vh, 400px);
  }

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
