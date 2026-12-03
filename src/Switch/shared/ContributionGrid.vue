<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import { agentLabel } from "../../composables/agentMeta";
import { useUnitFormat } from "../../composables/useUnitFormat";
import { modelTokensOf } from "../../composables/usageTokens";

const { t, locale } = useI18n();
const { formatStat } = useUnitFormat();

// 月份 / 星期标签跟随当前语言（zh-CN: 1月/一，en-US: Jan/M）
const monthText = (month) =>
  new Date(2000, month, 1).toLocaleDateString(locale.value, { month: 'short' });
const weekdayLabels = computed(() => {
  const narrow = (offset) =>
    new Date(2024, 0, 1 + offset).toLocaleDateString(locale.value, { weekday: 'narrow' });
  return ['', narrow(0), '', narrow(2), '', narrow(4), ''];
});

const props = defineProps({
  contributions: { type: Array, default: () => [] },
});

const CELL_SIZE = 12;
const CELL_GAP = 3;
const WEEK_WIDTH = CELL_SIZE + CELL_GAP;
const LABEL_WIDTH = 24;

const containerRef = ref(null);
const containerWidth = ref(700);

let resizeObserver = null;
const measureWidth = () => {
  const w = containerRef.value?.clientWidth || 0;
  // 面板隐藏（v-show display:none）或尚未完成布局时宽度为 0，不覆盖上一次有效值，
  // 否则 maxWeeks 会塌到最小 10 列，热力图只占一小截
  if (w > 0 && w !== containerWidth.value) containerWidth.value = w;
};

onMounted(() => {
  measureWidth();
  // 首次进入统计页时组件可能在 v-show 尚未生效的同一帧挂载（clientWidth=0），
  // 下一帧再补测一次
  requestAnimationFrame(measureWidth);
  window.addEventListener("resize", measureWidth);
  // 监听容器自身尺寸：uTools 窗口重新唤起、面板 0→非 0 都不会触发 window.resize，
  // ResizeObserver 能捕获这些变化
  if (window.ResizeObserver && containerRef.value) {
    resizeObserver = new ResizeObserver(measureWidth);
    resizeObserver.observe(containerRef.value);
  }
});

onUnmounted(() => {
  window.removeEventListener("resize", measureWidth);
  if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }
});

const maxWeeks = computed(() => {
  const available = containerWidth.value - LABEL_WIDTH;
  return Math.max(Math.floor(available / WEEK_WIDTH), 10);
});

const fmt = (num) => formatStat(num, { decimals: 1 });

// tooltip 里的模型行：按当天该模型用量降序。
// 「输入」取含缓存口径（= 未缓存输入 + 缓存读 + 缓存写），否则只要命中缓存，模型行的
// 输入 + 输出 就会远小于 agent 标题上的总量（Pi / Grok 这类缓存占比 98% 的 agent 相差一个数量级）。
// 有缓存时另起一行单列缓存，便于看清「输入里有多少是缓存」。
const modelLinesOf = (models, dayTotal) =>
  Object.entries(models || {})
    .map(([name, data]) => {
      // 不要叫 t：会遮住上面的 i18n t()
      const tk = modelTokensOf(data, dayTotal);
      return {
        name,
        input: fmt(tk.input),
        output: fmt(tk.output),
        cache: tk.cache > 0 ? fmt(tk.cache) : "",
        tokens: tk.tokens,
      };
    })
    .sort((a, b) => b.tokens - a.tokens);

// tooltip 模型行文本：「输入: x 输出: y」，有缓存时后面跟「缓存: z」
const lineText = (m) => {
  const base = t('usage.tooltipLine', { input: m.input, output: m.output });
  return m.cache ? `${base} ${t('usage.tooltipCache', { cache: m.cache })}` : base;
};

// 按 agent 分组的 tooltip 数据：通用统计页的每日贡献带 agentModels（各 agent 当天的归属与模型明细），
// 按当天用量降序分组；单 agent 统计页没有该字段 → 返回空数组，tooltip 走未分组的平铺渲染
const buildAgentGroups = (day) => {
  const entries = Object.entries(day.agentModels || {});
  if (!entries.length) return [];
  return entries
    .map(([agent, group]) => ({
      agent,
      label: agentLabel(agent),
      tokens: group.tokens || 0,
      totalText: fmt(group.tokens || 0),
      lines: modelLinesOf(group.models, group.tokens || 0),
    }))
    .filter((g) => g.lines.length > 0)
    .sort((a, b) => b.tokens - a.tokens);
};

// 只给当前悬浮的那一天生成 tooltip 内容。以前每个单元格都渲染一个 TDesign Tooltip，
// 365 天 × 每天全部模型会在数据量大时产生数万 VNode，直接卡死主线程；现在整个热力图
// 共用一个自绘浮层，模型行只在鼠标移入时计算。
const hover = ref(null); // { day, x, y, ready }：x / y 是相对 contrib-wrapper 的左上角坐标
const tipRef = ref(null);
const hoverDay = computed(() => hover.value?.day || null);
const hoverGroups = computed(() => (hoverDay.value ? buildAgentGroups(hoverDay.value) : []));
const hoverModelLines = computed(() =>
  hoverDay.value && hoverGroups.value.length === 0
    ? modelLinesOf(hoverDay.value.models, hoverDay.value.tokens || 0)
    : []
);

const TIP_MARGIN = 8;
const TIP_GAP = 8;
let tipAnchorRect = null;
let tipSeq = 0;

// 先以隐藏状态渲染浮层，拿到真实宽高后再定位：宽度随模型名在 160–320px 之间变化，
// 高度也会随 agent / 模型数量变化，按固定半宽估算会在窗口边缘越界。
const placeTip = () => {
  const tip = tipRef.value;
  const wrap = containerRef.value;
  if (!hover.value || !tip || !wrap || !tipAnchorRect) return;

  const tipRect = tip.getBoundingClientRect();
  const wrapRect = wrap.getBoundingClientRect();
  const anchor = tipAnchorRect;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // 横向：居中对齐单元格，再整体夹回视口内
  const maxLeft = Math.max(TIP_MARGIN, vw - tipRect.width - TIP_MARGIN);
  const left = Math.min(
    Math.max(anchor.left + anchor.width / 2 - tipRect.width / 2, TIP_MARGIN),
    maxLeft
  );

  // 纵向：优先放单元格上方；上方不够翻到下方，两侧都不够时选空间更大的一侧并夹回视口内
  const above = anchor.top - TIP_GAP - tipRect.height;
  const below = anchor.bottom + TIP_GAP;
  let top;
  if (above >= TIP_MARGIN) {
    top = above;
  } else if (below + tipRect.height <= vh - TIP_MARGIN) {
    top = below;
  } else {
    top = anchor.top >= vh - anchor.bottom ? above : below;
  }
  top = Math.min(Math.max(top, TIP_MARGIN), Math.max(TIP_MARGIN, vh - tipRect.height - TIP_MARGIN));

  hover.value = {
    ...hover.value,
    x: left - wrapRect.left,
    y: top - wrapRect.top,
    ready: true,
  };
};

const showTip = (day, event) => {
  if (!day.date || !containerRef.value) return;
  tipAnchorRect = event.currentTarget.getBoundingClientRect();
  const seq = ++tipSeq;
  hover.value = { day, x: 0, y: 0, ready: false };
  nextTick(() => {
    if (seq === tipSeq && hover.value) placeTip();
  });
};

const hideTip = () => {
  tipSeq++;
  tipAnchorRect = null;
  hover.value = null;
};

// 日期筛选 / 数据刷新后旧的悬浮日期可能已不在新数据里
watch(
  () => props.contributions,
  () => {
    hover.value = null;
  }
);

const allWeeks = computed(() => {
  const contribs = props.contributions || [];
  if (!contribs.length) return [];
  const maxTokens = Math.max(...contribs.map((d) => d.tokens), 1);
  const byDate = new Map(contribs.map((d) => [d.date, d]));

  const pad2 = (n) => String(n).padStart(2, "0");
  const keyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  // GitHub 风格：固定展示最近 maxWeeks 周（截止到今天），数据不足的早期周补空单元格，保证铺满整行
  // 起点回退到上一个周日对齐，因此列数恒为 maxWeeks（最多 +1 列，由 visibleWeeks 截断最左侧）
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - (maxWeeks.value * 7 - 1));
  start.setDate(start.getDate() - start.getDay()); // 对齐到周日

  const result = [];
  let currentWeek = [];
  const lastKey = keyOf(today); // 用日期字符串比较，避开 Date 对象携带的时分判（跨夏令时会漏掉今天那一格）
  const cursor = new Date(start);
  while (keyOf(cursor) <= lastKey) {
    const key = keyOf(cursor);
    const d = byDate.get(key);
    let level = 0;
    if (d && d.tokens > 0) {
      const ratio = d.tokens / maxTokens;
      level = ratio <= 0.1 ? 1 : ratio <= 0.3 ? 2 : ratio <= 0.6 ? 3 : 4;
    }
    currentWeek.push({
      date: key,
      tokens: d ? d.tokens : 0,
      models: d ? d.models : undefined,
      agentModels: d ? d.agentModels : undefined,
      level,
      totalText: d ? fmt(d.tokens) : "0",
    });
    if (currentWeek.length === 7) { result.push(currentWeek); currentWeek = []; }
    cursor.setDate(cursor.getDate() + 1);
  }
  // 本周未过完：最后一列补不可见占位格（.level--1 为 visibility:hidden），保持列宽稳定
  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) currentWeek.push({ date: "", level: -1 });
    result.push(currentWeek);
  }
  return result;
});

const visibleWeeks = computed(() => {
  const all = allWeeks.value;
  return all.slice(Math.max(0, all.length - maxWeeks.value));
});

const gridWidth = computed(() => {
  const count = visibleWeeks.value.length;
  if (!count) return 0;
  return count * CELL_SIZE + (count - 1) * CELL_GAP;
});

const monthLabels = computed(() => {
  const weeks = visibleWeeks.value;
  if (!weeks.length) return [];
  const labels = [];
  let currentMonth = -1, span = 0;
  for (const week of weeks) {
    const validDay = week.find((d) => d.date);
    if (!validDay) { span++; continue; }
    const month = new Date(validDay.date + "T00:00:00").getMonth();
    if (month !== currentMonth) {
      if (currentMonth !== -1) labels.push({ text: monthText(currentMonth), span });
      currentMonth = month; span = 1;
    } else { span++; }
  }
  if (currentMonth !== -1) labels.push({ text: monthText(currentMonth), span });
  return labels;
});
</script>

<template>
  <div ref="containerRef" class="contrib-wrapper" v-if="visibleWeeks.length">
    <div class="contrib-months">
      <div class="contrib-label-space"></div>
      <div class="contrib-month-row" :style="{ width: gridWidth + 'px' }">
        <div v-for="(label, i) in monthLabels" :key="i" class="contrib-month" :style="{ flex: label.span }">
          {{ label.text }}
        </div>
      </div>
    </div>
    <div class="contrib-body">
      <div class="contrib-day-labels">
        <span v-for="(label, i) in weekdayLabels" :key="i">{{ label }}</span>
      </div>
      <div class="contrib-grid" :style="{ width: gridWidth + 'px' }">
        <div v-for="(week, wi) in visibleWeeks" :key="wi" class="contrib-week">
          <template v-for="(day, di) in week" :key="di">
            <div
              v-if="day.date"
              :class="['contrib-cell', `level-${day.level}`]"
              @mouseenter="showTip(day, $event)"
              @mouseleave="hideTip"
            ></div>
            <div v-else :class="['contrib-cell', `level-${day.level}`]"></div>
          </template>
        </div>
      </div>
    </div>

    <!-- 单个悬浮浮层：只按当前 hover 的日期计算模型明细，避免 365 个 Tooltip 同时构建内容 -->
    <div
      v-if="hover"
      ref="tipRef"
      class="contrib-tip"
      :style="{
        left: hover.x + 'px',
        top: hover.y + 'px',
        visibility: hover.ready ? 'visible' : 'hidden',
      }"
    >
      <div class="tip-content">
        <div class="tip-header">
          <span class="tip-date">{{ hover.day.date }}</span>
          <span class="tip-total">{{ hover.day.totalText || '0' }}</span>
        </div>
        <!-- 通用统计页：按 agent 分组（标题 + 该 agent 的模型明细） -->
        <template v-if="hoverGroups.length">
          <div v-for="group in hoverGroups" :key="group.agent" class="tip-group">
            <div class="tip-group-header">
              <span class="tip-agent">{{ group.label }}</span>
              <span class="tip-group-total">{{ group.totalText }}</span>
            </div>
            <div v-for="m in group.lines" :key="m.name" class="tip-line tip-line-grouped">
              <span class="tip-name">{{ m.name }}</span>
              <span class="tip-detail">{{ lineText(m) }}</span>
            </div>
          </div>
        </template>
        <!-- 单 agent 统计页：不分组，直接平铺 -->
        <template v-else>
          <div v-for="m in hoverModelLines" :key="m.name" class="tip-line">
            <span class="tip-name">{{ m.name }}</span>
            <span class="tip-detail">{{ lineText(m) }}</span>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.contrib-wrapper {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.contrib-months {
  display: flex;
  align-items: center;
}

.contrib-label-space {
  width: 24px;
  flex-shrink: 0;
}

.contrib-month-row {
  display: flex;
}

.contrib-month {
  font-size: 11px;
  color: var(--td-text-color-placeholder);
  overflow: hidden;
  white-space: nowrap;
}

.contrib-body {
  display: flex;
  gap: 4px;
  align-items: flex-start;
}

.contrib-day-labels {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 20px;
  flex-shrink: 0;
}

.contrib-day-labels span {
  height: 12px;
  line-height: 12px;
  font-size: 10px;
  color: var(--td-text-color-placeholder);
  display: flex;
  align-items: center;
}

.contrib-grid {
  display: flex;
  gap: 3px;
}

.contrib-week {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex-shrink: 0;
}

.contrib-cell {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  cursor: default;
  box-sizing: border-box;
  transition: outline 0.1s;
}

.contrib-cell.level--1 {
  visibility: hidden;
}

.contrib-cell.level-0 {
  background: var(--td-bg-color-component);
}

/* 浅色模式贡献墙颜色 */
.contrib-cell.level-1 {
  background: #9be9a8;
}

.contrib-cell.level-2 {
  background: #40c463;
}

.contrib-cell.level-3 {
  background: #30a14e;
}

.contrib-cell.level-4 {
  background: #216e39;
}

/* 深色模式贡献墙颜色 */
:root[theme-mode="dark"] .contrib-cell.level-1 {
  background: #0e4429;
}

:root[theme-mode="dark"] .contrib-cell.level-2 {
  background: #006d32;
}

:root[theme-mode="dark"] .contrib-cell.level-3 {
  background: #26a641;
}

:root[theme-mode="dark"] .contrib-cell.level-4 {
  background: #39d353;
}

.contrib-cell:hover {
  outline: 1px solid var(--td-text-color-primary);
  outline-offset: 1px;
}

/* Tooltip：整个热力图共用一个浮层，位置随悬浮格子更新 */
.contrib-tip {
  position: absolute;
  z-index: 20;
  box-sizing: border-box;
  /* 宽度跟着内容走：模型名 + 输入/输出/缓存必须同一行，不能因为固定 320px 折行 */
  width: max-content;
  min-width: 160px;
  max-width: calc(100vw - 16px);
  padding: 8px 10px;
  border-radius: var(--td-radius-medium, 6px);
  color: #fff;
  background: var(--td-gray-color-13, #2c2c2c);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
  pointer-events: none;
}

/* Tooltip content */
.tip-content {
  min-width: 160px;
  /* agent 很多的极端日期仍可能超出一屏：把高度上限压到视口的一部分，超出部分在弹窗内部滚动。 */
  max-height: 70vh;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.tip-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 6px;
  padding-bottom: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  white-space: nowrap;
}

.tip-date {
  font-weight: 600;
  font-size: 12px;
}

.tip-total {
  font-size: 11px;
  font-weight: 500;
}

.tip-line {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 12px;
  line-height: 1.8;
  white-space: nowrap;
}

/* 按 agent 分组：组间细分隔线，组内模型行缩进 */
.tip-group + .tip-group {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px dashed rgba(255, 255, 255, 0.14);
}

.tip-group-header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.8;
  white-space: nowrap;
}

.tip-agent {
  opacity: 0.95;
}

.tip-group-total {
  opacity: 0.7;
  font-weight: 500;
  font-size: 11px;
}

.tip-line-grouped {
  padding-left: 10px;
}

/* 模型名在窗口极窄时可以让位并省略，明细始终整行显示 */
.tip-name {
  opacity: 0.7;
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tip-detail {
  opacity: 0.9;
  flex: 0 0 auto;
}
</style>
