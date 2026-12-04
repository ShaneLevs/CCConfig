<script setup>
/**
 * 落地页正文。
 * 顶部导航由 VitePress 默认主题提供，这里只接管从导航栏到页脚之间的全部内容。
 * 文案按语言取 content.js 里的一套，中英文共用同一套版式。
 *
 * 版式取产品的材料做结构：能力清单按「真实路径 / 端点」成行排布，
 * 路径用等宽字体，这是本页唯一的图形化装饰；其余部分靠留白与发丝线分隔。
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

    <section class="ad-section" aria-labelledby="ad-manifest-title">
      <header class="ad-head">
        <p class="ad-eyebrow">{{ content.sections.manifest.eyebrow }}</p>
        <h2 id="ad-manifest-title" class="ad-head__title">{{ content.sections.manifest.title }}</h2>
        <p class="ad-head__lead">{{ content.sections.manifest.lead }}</p>
      </header>

      <ul class="ad-manifest">
        <li v-for="row in content.manifest.rows" :key="row.id" class="ad-manifest__item">
          <a class="ad-row" :href="withBase(row.href)">
            <span class="ad-row__name">{{ row.name }}</span>
            <code class="ad-row__path">{{ row.mono }}</code>
            <span class="ad-row__desc">{{ row.desc }}</span>
            <span class="ad-row__arrow" aria-hidden="true">
              <GlyphIcon name="arrow" :size="16" />
            </span>
          </a>
        </li>
      </ul>
    </section>

    <section class="ad-section ad-section--rule" aria-labelledby="ad-agents-title">
      <header class="ad-head">
        <p class="ad-eyebrow">{{ content.sections.agents.eyebrow }}</p>
        <h2 id="ad-agents-title" class="ad-head__title">{{ content.sections.agents.title }}</h2>
        <p class="ad-head__lead">{{ content.sections.agents.lead }}</p>
      </header>

      <ul class="ad-agents">
        <li v-for="agent in agents" :key="agent.id" class="ad-agent">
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

    <section class="ad-section ad-section--rule" aria-labelledby="ad-shapes-title">
      <header class="ad-head">
        <p class="ad-eyebrow">{{ content.sections.shapes.eyebrow }}</p>
        <h2 id="ad-shapes-title" class="ad-head__title">{{ content.sections.shapes.title }}</h2>
        <p class="ad-head__lead">{{ content.sections.shapes.lead }}</p>
      </header>

      <div class="ad-shapes">
        <article v-for="shape in content.shapes" :key="shape.id" class="ad-shape">
          <header class="ad-shape__head">
            <h3 class="ad-shape__title">{{ shape.name }}</h3>
            <p class="ad-shape__badge">{{ shape.badge }}</p>
          </header>
          <p class="ad-shape__desc">{{ shape.desc }}</p>
          <dl class="ad-specs">
            <div v-for="spec in shape.specs" :key="spec.k" class="ad-specs__row">
              <dt>{{ spec.k }}</dt>
              <dd>{{ spec.v }}</dd>
            </div>
          </dl>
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

    <section class="ad-section ad-section--quiet" aria-labelledby="ad-privacy-title">
      <header class="ad-head">
        <p class="ad-eyebrow">{{ content.sections.privacy.eyebrow }}</p>
        <h2 id="ad-privacy-title" class="ad-head__title">{{ content.sections.privacy.title }}</h2>
        <p class="ad-head__lead">{{ content.sections.privacy.lead }}</p>
      </header>

      <ul class="ad-privacy__list">
        <li v-for="point in content.privacy.points" :key="point.title" class="ad-privacy__item">
          <h3 class="ad-privacy__title">{{ point.title }}</h3>
          <p class="ad-privacy__desc">{{ point.desc }}</p>
        </li>
      </ul>

      <p class="ad-privacy__note">{{ content.privacy.note }}</p>
      <p class="ad-more">
        <a :href="withBase(content.privacy.link.href)">
          {{ content.privacy.link.label }}
          <GlyphIcon name="arrow" :size="15" />
        </a>
      </p>
    </section>

    <section class="ad-section ad-cta" aria-labelledby="ad-cta-title">
      <div class="ad-cta__inner">
        <img class="ad-cta__logo" :src="asset(content.brand.logo)" alt="" width="56" height="56" loading="lazy" />
        <h2 id="ad-cta-title" class="ad-cta__title">{{ content.sections.cta.title }}</h2>
        <p class="ad-cta__lead">{{ content.sections.cta.lead }}</p>
        <div class="ad-cta__actions">
          <a class="ad-btn ad-btn--primary" :href="content.hero.primary.href" target="_blank" rel="noreferrer">
            <GlyphIcon name="download" :size="17" />
            <span>{{ content.hero.primary.label }}</span>
          </a>
          <a class="ad-btn ad-btn--ghost" :href="withBase(content.hero.secondary.href)">
            <GlyphIcon name="book" :size="17" />
            <span>{{ content.hero.secondary.label }}</span>
          </a>
        </div>
      </div>
    </section>

    <footer class="ad-footer">
      <div class="ad-footer__inner">
        <a class="ad-footer__brand" :href="content.brand.repo" target="_blank" rel="noreferrer">
          <img :src="asset(content.brand.logo)" alt="" width="22" height="22" loading="lazy" />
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
  color: var(--ad-text-1);
}

.ad-section {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 88px 24px;
}

/* 上一段结束后的发丝线：用上边框而不是背景块，保持整页同一底色 */
.ad-section--rule {
  border-top: 1px solid var(--ad-line);
}

.ad-section--quiet {
  padding-top: 72px;
  padding-bottom: 72px;
}

.ad-head {
  max-width: 660px;
  margin: 0 0 44px;
}

.ad-eyebrow {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ad-text-3);
}

.ad-head__title {
  margin: 0;
  font-size: clamp(24px, 2.6vw, 32px);
  line-height: 1.22;
  font-weight: 650;
  letter-spacing: -0.018em;
  color: var(--ad-text-1);
  text-wrap: balance;
}

.ad-head__lead {
  margin: 12px 0 0;
  font-size: 15.5px;
  line-height: 1.7;
  color: var(--ad-text-2);
}

/* ---------- 能力清单：本页的签名结构 ---------- */
.ad-manifest {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--ad-line);
}

.ad-row {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.25fr) minmax(0, 2fr) 24px;
  align-items: baseline;
  gap: 4px 28px;
  padding: 20px 8px 20px 4px;
  border-bottom: 1px solid var(--ad-line);
  color: inherit;
  text-decoration: none;
  transition: background-color 140ms ease;
}

.ad-row:hover {
  background: var(--ad-hover);
}

.ad-row__name {
  font-size: 15.5px;
  font-weight: 600;
  color: var(--ad-text-1);
}

.ad-row__path {
  font-family: var(--ad-font-mono);
  font-size: 13px;
  line-height: 1.5;
  color: var(--ad-accent);
  word-break: break-word;
}

.ad-row__desc {
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ad-text-2);
}

.ad-row__arrow {
  align-self: center;
  color: var(--ad-text-3);
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 140ms ease, transform 140ms ease;
}

.ad-row:hover .ad-row__arrow,
.ad-row:focus-visible .ad-row__arrow {
  opacity: 1;
  transform: none;
}

.ad-row:focus-visible {
  outline: 2px solid var(--ad-accent);
  outline-offset: -2px;
  background: var(--ad-hover);
}

/* ---------- 应用 ---------- */
.ad-agents {
  display: grid;
  grid-template-columns: repeat(15, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ad-agent {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
}

.ad-agent__tile {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 14px;
  border: 1px solid var(--ad-line);
  background: var(--ad-surface);
  transition: border-color 140ms ease;
}

.ad-agent:hover .ad-agent__tile {
  border-color: var(--ad-line-strong);
}

.ad-agent__tile img {
  width: 60%;
  height: 60%;
  object-fit: contain;
}

.ad-agent__tile.is-round img {
  border-radius: 23%;
}

.ad-agent__name {
  font-size: 11.5px;
  line-height: 1.35;
  text-align: center;
  color: var(--ad-text-3);
  overflow-wrap: anywhere;
}

.ad-more {
  margin: 26px 0 0;
}

.ad-more a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ad-accent);
  text-decoration: none;
  border-bottom: 1px solid transparent;
  padding-bottom: 2px;
  transition: gap 140ms ease, border-color 140ms ease;
}

.ad-more a:hover {
  gap: 9px;
  border-bottom-color: var(--ad-accent);
}

/* ---------- 两种形态 ---------- */
.ad-shapes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.ad-shape {
  padding: 26px 26px 22px;
  border: 1px solid var(--ad-line);
  border-radius: 14px;
  background: var(--ad-surface);
}

.ad-shape__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.ad-shape__title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--ad-text-1);
}

.ad-shape__badge {
  margin: 0;
  font-size: 12px;
  color: var(--ad-text-3);
}

.ad-shape__desc {
  margin: 10px 0 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--ad-text-2);
}

.ad-specs {
  margin: 18px 0 0;
  border-top: 1px solid var(--ad-line);
}

.ad-specs__row {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--ad-line);
  font-size: 13px;
}

.ad-specs dt {
  color: var(--ad-text-3);
}

.ad-specs dd {
  margin: 0;
  color: var(--ad-text-1);
}

.ad-shape__fit {
  margin: 16px 0 0;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--ad-text-3);
}

/* ---------- 隐私 ---------- */
.ad-privacy__list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ad-privacy__item {
  padding-top: 16px;
  border-top: 1px solid var(--ad-line);
}

.ad-privacy__title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ad-text-1);
}

.ad-privacy__desc {
  margin: 6px 0 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--ad-text-2);
}

.ad-privacy__note {
  max-width: 720px;
  margin: 28px 0 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--ad-text-3);
}

/* ---------- 收尾 ---------- */
.ad-cta {
  padding-top: 40px;
  padding-bottom: 96px;
}

.ad-cta__inner {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 44px 40px;
  border-radius: 18px;
  border: 1px solid var(--ad-line);
  background: var(--ad-surface);
}

.ad-cta__logo {
  width: 56px;
  height: 56px;
  border-radius: 13px;
}

.ad-cta__title {
  margin: 20px 0 0;
  font-size: clamp(22px, 2.4vw, 28px);
  line-height: 1.25;
  font-weight: 650;
  letter-spacing: -0.018em;
  color: var(--ad-text-1);
}

.ad-cta__lead {
  margin: 8px 0 0;
  font-size: 14.5px;
  line-height: 1.7;
  color: var(--ad-text-2);
}

.ad-cta__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 24px;
}

.ad-footer {
  border-top: 1px solid var(--ad-line);
}

.ad-footer__inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 28px;
  max-width: 1080px;
  margin: 0 auto;
  padding: 26px 24px;
}

.ad-footer__brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--ad-text-1);
  text-decoration: none;
}

.ad-footer__brand img {
  width: 22px;
  height: 22px;
}

.ad-footer__links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
}

.ad-footer__links a {
  font-size: 13px;
  color: var(--ad-text-2);
  text-decoration: none;
}

.ad-footer__links a:hover {
  color: var(--ad-text-1);
}

.ad-footer__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 12.5px;
  color: var(--ad-text-3);
}

.ad-footer__dot {
  opacity: 0.6;
}

@media (max-width: 1000px) {
  .ad-agents {
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 12px 8px;
  }

  .ad-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr) 24px;
    gap: 6px 20px;
  }

  .ad-row__path {
    grid-row: 1;
    grid-column: 2;
    text-align: right;
  }

  .ad-row__desc {
    grid-column: 1 / span 2;
  }

  .ad-row__arrow {
    grid-row: 1;
    grid-column: 3;
  }
}

@media (max-width: 860px) {
  .ad-section {
    padding: 64px 20px;
  }

  .ad-head {
    margin-bottom: 32px;
  }

  .ad-shapes {
    grid-template-columns: minmax(0, 1fr);
  }

  .ad-privacy__list {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }

  .ad-cta {
    padding-bottom: 64px;
  }

  .ad-cta__inner {
    padding: 32px 22px;
  }
}

@media (max-width: 600px) {
  .ad-agents {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }

  .ad-row {
    grid-template-columns: minmax(0, 1fr) 20px;
    padding: 16px 4px;
  }

  .ad-row__path,
  .ad-row__desc {
    grid-column: 1;
    grid-row: auto;
    text-align: left;
  }

  .ad-row__arrow {
    grid-row: 1;
    grid-column: 2;
    opacity: 1;
    transform: none;
  }

  .ad-footer__inner {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
