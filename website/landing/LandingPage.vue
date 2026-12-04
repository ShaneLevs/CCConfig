<script setup>
/**
 * 落地页正文。
 * 顶部导航由 VitePress 默认主题提供，这里只接管从导航栏到页脚之间的全部内容。
 * 文案按语言取 content.js 里的一套，中英文共用同一套版式。
 */
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import HeroStage from './HeroStage.vue'
import GlyphIcon from './components/GlyphIcon.vue'
import { agents, landingContent } from './content.js'

const { lang } = useData()
const content = computed(() => landingContent(lang.value))
const asset = (path) => withBase('/' + path)
</script>

<template>
  <div class="ad-landing">
    <HeroStage />

    <section class="ad-section" aria-labelledby="ad-features-title">
      <header class="ad-section__head">
        <p class="ad-eyebrow">{{ content.sections.features.eyebrow }}</p>
        <h2 id="ad-features-title" class="ad-section__title">{{ content.sections.features.title }}</h2>
        <p class="ad-section__lead">{{ content.sections.features.lead }}</p>
      </header>

      <div class="ad-grid ad-grid--features">
        <a v-for="item in content.features" :key="item.id" class="ad-card ad-feature" :href="withBase(item.href)">
          <span class="ad-feature__icon">
            <GlyphIcon :name="item.icon" :size="21" />
          </span>
          <h3 class="ad-feature__title">{{ item.title }}</h3>
          <p class="ad-feature__desc">{{ item.desc }}</p>
          <span class="ad-feature__more">
            {{ content.more }}
            <GlyphIcon name="arrow" :size="14" />
          </span>
        </a>
      </div>
    </section>

    <section class="ad-section ad-section--band" aria-labelledby="ad-agents-title">
      <header class="ad-section__head">
        <p class="ad-eyebrow">{{ content.sections.agents.eyebrow }}</p>
        <h2 id="ad-agents-title" class="ad-section__title">{{ content.sections.agents.title }}</h2>
        <p class="ad-section__lead">{{ content.sections.agents.lead }}</p>
      </header>

      <ul class="ad-agents">
        <li v-for="agent in agents" :key="agent.id" class="ad-agent" :title="agent.name">
          <span class="ad-agent__tile" :class="{ 'is-round': agent.round }">
            <img :src="asset(agent.icon)" :alt="agent.name" loading="lazy" decoding="async" />
          </span>
          <span class="ad-agent__name">{{ agent.name }}</span>
        </li>
      </ul>

      <p class="ad-more">
        <a :href="withBase(content.agentsFooter.href)">
          {{ content.agentsFooter.label }}
          <GlyphIcon name="arrow" :size="15" />
        </a>
      </p>
    </section>

    <section class="ad-section" aria-labelledby="ad-shapes-title">
      <header class="ad-section__head">
        <p class="ad-eyebrow">{{ content.sections.shapes.eyebrow }}</p>
        <h2 id="ad-shapes-title" class="ad-section__title">{{ content.sections.shapes.title }}</h2>
        <p class="ad-section__lead">{{ content.sections.shapes.lead }}</p>
      </header>

      <div class="ad-grid ad-grid--shapes">
        <article v-for="shape in content.shapes" :key="shape.id" class="ad-card ad-shape">
          <div class="ad-shape__head">
            <span class="ad-shape__icon">
              <GlyphIcon :name="shape.icon" :size="22" />
            </span>
            <div>
              <h3 class="ad-shape__title">{{ shape.name }}</h3>
              <p class="ad-shape__badge">{{ shape.badge }}</p>
            </div>
          </div>
          <p class="ad-shape__desc">{{ shape.desc }}</p>
          <ol class="ad-shape__steps">
            <li v-for="step in shape.steps" :key="step">{{ step }}</li>
          </ol>
          <p class="ad-shape__fit">{{ shape.fit }}</p>
        </article>
      </div>

      <p class="ad-more">
        <a :href="withBase(content.shapesFooter.href)">
          {{ content.shapesFooter.label }}
          <GlyphIcon name="arrow" :size="15" />
        </a>
      </p>
    </section>

    <section class="ad-section ad-section--band" aria-labelledby="ad-privacy-title">
      <div class="ad-privacy">
        <header class="ad-section__head ad-section__head--left">
          <p class="ad-eyebrow">{{ content.sections.privacy.eyebrow }}</p>
          <h2 id="ad-privacy-title" class="ad-section__title">{{ content.sections.privacy.title }}</h2>
          <p class="ad-section__lead">{{ content.sections.privacy.lead }}</p>
        </header>

        <ul class="ad-privacy__list">
          <li v-for="point in content.privacy.points" :key="point.title" class="ad-privacy__item">
            <span class="ad-privacy__icon">
              <GlyphIcon :name="point.icon" :size="20" />
            </span>
            <h3 class="ad-privacy__title">{{ point.title }}</h3>
            <p class="ad-privacy__desc">{{ point.desc }}</p>
          </li>
        </ul>

        <p class="ad-privacy__note">{{ content.privacy.note }}</p>
        <p class="ad-more ad-more--left">
          <a :href="withBase(content.privacy.link.href)">
            {{ content.privacy.link.label }}
            <GlyphIcon name="arrow" :size="15" />
          </a>
        </p>
      </div>
    </section>

    <section class="ad-section ad-cta" aria-labelledby="ad-cta-title">
      <div class="ad-cta__panel">
        <img class="ad-cta__logo" :src="asset(content.brand.logo)" alt="" width="72" height="72" loading="lazy" />
        <h2 id="ad-cta-title" class="ad-cta__title">{{ content.sections.cta.title }}</h2>
        <p class="ad-cta__lead">{{ content.sections.cta.lead }}</p>
        <div class="ad-cta__actions">
          <a class="ad-btn ad-btn--primary" :href="content.hero.primary.href" target="_blank" rel="noreferrer">
            <GlyphIcon name="download" :size="18" />
            <span>{{ content.hero.primary.label }}</span>
          </a>
          <a class="ad-btn ad-btn--ghost" :href="withBase(content.hero.secondary.href)">
            <GlyphIcon name="book" :size="18" />
            <span>{{ content.hero.secondary.label }}</span>
          </a>
        </div>
      </div>
    </section>

    <footer class="ad-footer">
      <div class="ad-footer__inner">
        <a class="ad-footer__brand" :href="content.brand.repo" target="_blank" rel="noreferrer">
          <img :src="asset(content.brand.logo)" alt="" width="26" height="26" loading="lazy" />
          <span>{{ content.brand.name }}</span>
        </a>

        <nav class="ad-footer__links" :aria-label="content.footer.nav">
          <a
            v-for="link in content.footer.links"
            :key="link.label"
            :href="link.external ? link.href : withBase(link.href)"
            :target="link.external ? '_blank' : undefined"
            :rel="link.external ? 'noreferrer' : undefined"
          >
            {{ link.label }}
          </a>
        </nav>

        <p class="ad-footer__meta">
          <span>{{ content.footer.license }}</span>
          <span class="ad-footer__dot" aria-hidden="true">·</span>
          <span>{{ content.footer.note }}</span>
        </p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.ad-landing {
  width: 100%;
  overflow-x: clip;
}

.ad-section {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 72px 24px;
}

.ad-section--band {
  max-width: none;
  padding: 72px 24px;
  background: var(--vp-c-bg-alt);
  border-top: 1px solid var(--vp-c-divider);
  border-bottom: 1px solid var(--vp-c-divider);
}

.ad-section--band > .ad-section__head,
.ad-section--band > .ad-agents,
.ad-section--band > .ad-more,
.ad-section--band > .ad-privacy {
  max-width: 1180px;
  margin-right: auto;
  margin-left: auto;
}

.ad-section__head {
  max-width: 720px;
  margin: 0 auto 40px;
  text-align: center;
}

.ad-section__head--left {
  margin-left: 0;
  text-align: left;
}

.ad-eyebrow {
  margin: 0 0 12px;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  background: var(--ad-gradient);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.ad-section__title {
  margin: 0;
  font-size: 30px;
  line-height: 1.28;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
}

.ad-section__lead {
  margin: 14px 0 0;
  font-size: 15.5px;
  line-height: 1.75;
  color: var(--vp-c-text-2);
}

.ad-grid {
  display: grid;
  gap: 16px;
}

.ad-grid--features {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.ad-grid--shapes {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  max-width: 980px;
  margin: 0 auto;
}

.ad-card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 22px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 16px;
  background: var(--vp-c-bg);
  overflow: hidden;
  transition: border-color 200ms ease, transform 200ms ease, box-shadow 200ms ease;
}

.ad-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--ad-gradient);
  opacity: 0;
  pointer-events: none;
  transition: opacity 200ms ease;
  mask: linear-gradient(#000, #000) content-box, linear-gradient(#000, #000);
  mask-composite: exclude;
  padding: 1px;
}

.ad-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 28px rgba(16, 24, 40, 0.08);
}

.ad-card:hover::after {
  opacity: 0.5;
}

.ad-feature {
  color: inherit;
  text-decoration: none;
}

.ad-feature__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  margin-bottom: 16px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}

.ad-feature__title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--vp-c-text-1);
}

.ad-feature__desc {
  margin: 8px 0 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.ad-feature__more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 16px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--vp-c-text-3);
  transition: color 160ms ease, gap 160ms ease;
}

.ad-feature:hover .ad-feature__more {
  gap: 8px;
  color: var(--vp-c-text-1);
}

.ad-agents {
  display: grid;
  grid-template-columns: repeat(15, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ad-agent {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 8px 2px;
}

.ad-agent__tile {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 16px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  transition: transform 200ms cubic-bezier(0.2, 0.8, 0.3, 1.1), border-color 200ms ease,
    box-shadow 200ms ease;
}

.ad-agent__tile img {
  width: 62%;
  height: 62%;
  object-fit: contain;
}

.ad-agent__tile.is-round img {
  border-radius: 23%;
}

.ad-agent:hover .ad-agent__tile {
  transform: translateY(-3px);
  border-color: var(--vp-c-text-3);
  box-shadow: 0 10px 22px rgba(16, 24, 40, 0.1);
}

.ad-agent__name {
  font-size: 11.5px;
  line-height: 1.3;
  text-align: center;
  color: var(--vp-c-text-3);
  opacity: 0;
  transform: translateY(-2px);
  transition: opacity 180ms ease, transform 180ms ease;
}

.ad-agent:hover .ad-agent__name,
.ad-agent:focus-within .ad-agent__name {
  opacity: 1;
  transform: translateY(0);
  color: var(--vp-c-text-1);
}

.ad-more {
  margin: 28px 0 0;
  text-align: center;
}

.ad-more--left {
  margin-top: 16px;
  text-align: left;
}

.ad-more a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-text-1);
  text-decoration: none;
  border-bottom: 1px solid transparent;
  transition: gap 160ms ease, border-color 160ms ease;
}

.ad-more a:hover {
  gap: 10px;
  border-bottom-color: var(--vp-c-text-3);
}

.ad-shape__head {
  display: flex;
  align-items: center;
  gap: 14px;
}

.ad-shape__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 13px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}

.ad-shape__title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.ad-shape__badge {
  margin: 3px 0 0;
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--vp-c-text-3);
}

.ad-shape__desc {
  margin: 16px 0 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.ad-shape__steps {
  margin: 16px 0 0;
  padding: 0 0 0 18px;
  font-size: 13.5px;
  line-height: 1.9;
  color: var(--vp-c-text-2);
}

.ad-shape__steps li::marker {
  color: var(--vp-c-text-3);
}

.ad-shape__fit {
  margin: 16px 0 0;
  padding-top: 14px;
  border-top: 1px dashed var(--vp-c-divider);
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--vp-c-text-3);
}

.ad-privacy {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 20px 56px;
  align-items: start;
}

.ad-privacy .ad-section__head {
  grid-column: 1;
  margin-bottom: 0;
}

.ad-privacy__list {
  grid-column: 2;
  grid-row: 1 / span 2;
  display: grid;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ad-privacy__item {
  padding: 18px 20px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg);
}

.ad-privacy__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  margin-bottom: 10px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-1);
}

.ad-privacy__title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.ad-privacy__desc {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.ad-privacy__note {
  grid-column: 1;
  margin: 20px 0 0;
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--vp-c-text-3);
}

.ad-cta {
  padding-top: 80px;
  padding-bottom: 80px;
}

.ad-cta__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 56px 28px;
  border-radius: 24px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  text-align: center;
  overflow: hidden;
}

.ad-cta__panel::before {
  content: '';
  position: absolute;
  top: -40%;
  left: 50%;
  width: 620px;
  height: 420px;
  transform: translateX(-50%);
  background: radial-gradient(closest-side, rgba(47, 107, 255, 0.16), transparent);
  pointer-events: none;
}

.ad-cta__logo {
  position: relative;
  width: 72px;
  height: 72px;
  filter: drop-shadow(0 10px 22px rgba(16, 24, 40, 0.22));
}

.ad-cta__title {
  position: relative;
  margin: 22px 0 0;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
}

.ad-cta__lead {
  position: relative;
  margin: 10px 0 0;
  font-size: 14.5px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.ad-cta__actions {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 26px;
}

.ad-footer {
  border-top: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-alt);
}

.ad-footer__inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 28px;
  max-width: 1180px;
  margin: 0 auto;
  padding: 26px 24px;
}

.ad-footer__brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  text-decoration: none;
}

.ad-footer__brand img {
  width: 26px;
  height: 26px;
}

.ad-footer__links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
}

.ad-footer__links a {
  font-size: 13px;
  color: var(--vp-c-text-2);
  text-decoration: none;
  transition: color 160ms ease;
}

.ad-footer__links a:hover {
  color: var(--vp-c-text-1);
}

.ad-footer__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 12.5px;
  color: var(--vp-c-text-3);
}

.ad-footer__dot {
  opacity: 0.6;
}

@media (max-width: 1080px) {
  .ad-grid--features {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ad-agents {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
  }

  .ad-agent__name {
    opacity: 1;
    transform: none;
  }
}

@media (max-width: 900px) {
  .ad-privacy {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }

  .ad-privacy .ad-section__head,
  .ad-privacy__list,
  .ad-privacy__note {
    grid-column: 1;
  }

  .ad-privacy__list {
    grid-row: auto;
  }
}

@media (max-width: 860px) {
  .ad-section {
    padding: 56px 20px;
  }

  .ad-section__title {
    font-size: 25px;
  }

  .ad-grid--features {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ad-grid--shapes {
    grid-template-columns: minmax(0, 1fr);
  }

  .ad-cta {
    padding-top: 56px;
    padding-bottom: 56px;
  }

  .ad-cta__panel {
    padding: 40px 20px;
  }

  .ad-cta__title {
    font-size: 22px;
  }
}

@media (max-width: 560px) {
  .ad-grid--features {
    grid-template-columns: minmax(0, 1fr);
  }

  .ad-agents {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ad-agent__tile {
    border-radius: 14px;
  }

  .ad-footer__inner {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
