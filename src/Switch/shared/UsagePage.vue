<script setup>
// 通用统计页：Claude Code / Pi Agent / OpenCode / DSH 与「通用配置」汇总统计共用同一页面，仅数据源与文案不同。
// - 热力图：固定展示最近 N 周（铺满整行，GitHub 风格）
// - Token 柱状图：按时间堆叠，可切换「模型 / Agent」两个维度（仅通用统计页传入 chart 配置）
// - 模型使用分布：进度条相对最大值（最多的模型整条满，其余按比例）
import { ref, shallowRef, computed, onMounted, onUnmounted, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import { Card, Statistic, Empty, Button, DateRangePicker, Space, Tooltip, RadioGroup, RadioButton, MessagePlugin } from "tdesign-vue-next";
import {
  RefreshIcon, ArrowDownIcon, ArrowUpIcon, SumIcon,
  ChevronUpIcon, ChevronDownIcon,
} from "tdesign-icons-vue-next";
import ContributionGrid from "./ContributionGrid.vue";
import UsageTokenChart from "./UsageTokenChart.vue";
import { usePageRefresh } from "../../composables/usePageRefresh";
import { useUnitFormat } from "../../composables/useUnitFormat";
import { modelTokensOf } from "../../composables/usageTokens";
import "./styles/UsagePage.css";

const { t } = useI18n();
const { formatStat } = useUnitFormat();

const props = defineProps({
  // 所属 agent（由各 UsageView 传入）：切回本页时据此自动刷新
  pageApp: { type: String, default: "" },
  // 头部提示文案
  tip: { type: String, default: "" },
  // 数据加载函数：(force) => { summary, modelStats, contributions }（同步或 Promise 均可）
  fetcher: { type: Function, required: true },
  // 快速加载函数（可选）：返回落库/缓存历史（不解析源文件），同步值或 Promise 均可；
  // 返回 null 表示无快速数据。重统计（异步后台线程）完成后覆盖展示。
  quickFetcher: { type: Function, default: null },
  // 模型分布卡片右上角补充说明（如 Claude 的会话数口径说明）
  modelHint: { type: String, default: "" },
  // 完全无数据时的描述
  emptyDescription: { type: String, default: "" },
  // 完全无数据时的补充提示（如 OpenCode 的 db 路径说明）
  emptyHint: { type: String, default: "" },
  // Token 柱状图（仅通用统计页启用）：true 时在热力图下方展示可切换「模型 / Agent」维度的柱状图。
  // 数据完全来自 contributions 已有的 models / agentModels，不额外采集。
  showChart: { type: Boolean, default: false },
});

const loading = ref(false);
const showAllModels = ref(false);
const dateRange = ref([]);
// 首次进入先挂轻量骨架，下一帧再构建热力图 / 图表并启动读取。
const contentReady = ref(false);
// 柱状图拆分维度：按模型 / 按 Agent
const chartDimension = ref("model");
const chartDimensions = [
  { value: "model", labelKey: "usage.chartByModel" },
  { value: "agent", labelKey: "usage.chartByAgent" },
];

// 统计对象可能很大（365 天 × 每天全部模型）；整体替换即可，不需要 Vue 深度代理每个嵌套模型。
const usageData = shallowRef({
  summary: { totalTokens: 0, inputTokens: 0, outputTokens: 0 },
  modelStats: [],
  contributions: [],
});

const stats = [
  { key: "total", titleKey: "usage.statTotal", icon: SumIcon, colorClass: "stat-green", iconColor: "#52c41a" },
  { key: "input", titleKey: "usage.statInput", icon: ArrowUpIcon, colorClass: "stat-red", iconColor: "#f5222d" },
  { key: "output", titleKey: "usage.statOutput", icon: ArrowDownIcon, colorClass: "stat-pink", iconColor: "#eb2f96" },
];

const displayLimit = 5;

// 日期区间快捷预设：TDesign 的 presets 要求「标签 → 区间」的普通对象（PresetRange），
// 传数组不会被识别成预设，会原样渲染成文本（深色弹层底部显示 [object Object][object Object]）。
// 值用函数形式，点击时才取当天，避免页面长时间停留后预设过期；标签随语言切换。
const datePresets = computed(() => ({
  [t('usage.last7Days')]: () => [new Date(Date.now() - 6 * 864e5), new Date()],
  [t('usage.last30Days')]: () => [new Date(Date.now() - 29 * 864e5), new Date()],
}));

const hasDateFilter = computed(() => dateRange.value.length === 2);

// 按日期区间过滤并重新计算统计（兼容三种数据形状：
// day 可能带 inputTokens（OpenCode）或只带 outputTokens（Claude/Pi，输入 = 总量 - 输出）；
// model 可能带 cacheReadTokens/cacheCreationTokens）。
// 模型维度的口径统一走 modelTokensOf：落库的 models[].inputTokens 是未缓存输入（叠加缓存即可），
// 但旧档的 Codex 条目是已含缓存（不能再叠加），函数内部按「叠加后是否超过当天总量」判定。
const filteredData = computed(() => {
  const raw = usageData.value;
  if (!hasDateFilter.value) return raw;

  const [from, to] = dateRange.value;
  const filteredContributions = raw.contributions.filter(c => c.date >= from && c.date <= to);

  let totalTokens = 0, inputTokens = 0, outputTokens = 0;
  const modelMap = new Map();

  for (const day of filteredContributions) {
    const dayTotal = day.tokens || 0;
    const dayOut = day.outputTokens || 0;
    totalTokens += dayTotal;
    outputTokens += dayOut;
    inputTokens += day.inputTokens != null ? day.inputTokens : dayTotal - dayOut;
    if (day.models) {
      for (const [modelName, modelData] of Object.entries(day.models)) {
        if (!modelMap.has(modelName)) {
          modelMap.set(modelName, { name: modelName, tokens: 0, inputTokens: 0, outputTokens: 0 });
        }
        const m = modelMap.get(modelName);
        const t = modelTokensOf(modelData, dayTotal);
        m.tokens += t.tokens;
        m.inputTokens += t.input;
        m.outputTokens += t.output;
      }
    }
  }

  return {
    summary: { ...raw.summary, totalTokens, inputTokens, outputTokens },
    modelStats: Array.from(modelMap.values()).sort((a, b) => b.tokens - a.tokens),
    contributions: filteredContributions,
  };
});

const displayedModelStats = computed(() => {
  if (showAllModels.value) return filteredData.value.modelStats;
  return filteredData.value.modelStats.slice(0, displayLimit);
});

const hasMoreModels = computed(() => filteredData.value.modelStats.length > displayLimit);

// 模型进度条相对最大值：使用最多的模型整条拉满，其余按比例
const maxModelTokens = computed(() => filteredData.value.modelStats[0]?.tokens || 1);

const getStatValue = (key) => {
  const data = filteredData.value.summary;
  switch (key) {
    case "total": return data.totalTokens;
    case "input": return data.inputTokens;
    case "output": return data.outputTokens;
    default: return 0;
  }
};

// 柱状图数据：由（已按日期区间过滤的）contributions 派生，每天带两个维度的分类合计
// - 按模型：与「模型使用分布」同口径（modelTokensOf：含缓存输入 + 输出）
// - 按 Agent：取 agentModels（仅通用页有；单 agent 页没有该字段 → 该维度无可画数据）
// 柱高由各维度分类之和决定，不另传 total，避免柱高与分段口径不一致。
const chartDays = computed(() =>
  filteredData.value.contributions.map((day) => {
    const models = {};
    for (const [name, m] of Object.entries(day.models || {})) {
      const { tokens } = modelTokensOf(m, day.tokens || 0);
      if (tokens) models[name] = tokens;
    }
    const agents = {};
    for (const [id, group] of Object.entries(day.agentModels || {})) {
      const tokens = group.tokens || 0;
      if (tokens) agents[id] = tokens;
    }
    return { date: day.date, models, agents };
  })
);

const hasAnyData = computed(() =>
  usageData.value.contributions.length > 0 || usageData.value.modelStats.length > 0
);

const applyResult = (r) => {
  usageData.value = {
    summary: r?.summary || { totalTokens: 0, inputTokens: 0, outputTokens: 0 },
    modelStats: r?.modelStats || [],
    contributions: r?.contributions || [],
  };
};

// 等浏览器完成一次绘制：统计页首次挂载要创建 365 格热力图 + 图表，
// 同步读库/起任务会和挂载挤在同一帧，数据量大时直接卡死。
const waitForPaint = () =>
  new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => setTimeout(finish, 0));
      // 页面隐藏 / 窗口最小化时 rAF 可能不触发，避免刷新链永远停在第一步
      setTimeout(finish, 100);
    } else {
      setTimeout(finish, 0);
    }
  });

// 先让页面骨架/加载态完成首屏，再依次读快速历史和启动重统计。
// quickFetcher 可能是 worker 异步结果；每一步之间都让出一帧，避免同步前缀阻塞首屏。
let loadSeq = 0;
let frameId = 0;
let wakeTimer = 0;

const scheduleNextFrame = () =>
  new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    frameId = requestAnimationFrame(() => {
      frameId = 0;
      wakeTimer = setTimeout(finish, 0);
    });
    // 页面隐藏 / 最小化时 rAF 可能不触发，最多等 100ms 继续加载。
    wakeTimer = setTimeout(finish, 100);
  });

const loadData = async (forceRefresh = false) => {
  const seq = ++loadSeq;
  loading.value = true;
  if (!contentReady.value) {
    await scheduleNextFrame();
    if (seq !== loadSeq) return;
    contentReady.value = true;
    await nextTick();
    if (seq !== loadSeq) return;
  } else {
    await waitForPaint();
    if (seq !== loadSeq) return;
  }

  // 快速路径：展示落库/缓存的历史数据，页面立即可交互
  if (props.quickFetcher) {
    try {
      const quick = await props.quickFetcher();
      if (quick && seq === loadSeq) applyResult(quick);
    } catch (e) {
      console.warn("快速加载统计失败:", e);
    }
  }
  if (seq !== loadSeq) return;

  // 给快速数据一帧渲染时间，再启动重统计。
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (seq !== loadSeq) return;

  // 后台重统计：完成后自动刷新展示（仅当期间用户没有再次触发刷新时才应用，避免旧结果覆盖新数据）。
  // 失败时保留当前数据，不回退到同步全量解析，页面仍可滚动和切换。
  try {
    const r = await props.fetcher(forceRefresh);
    if (seq !== loadSeq) return; // 已有更新一次的加载，丢弃旧结果
    applyResult(r);
  } catch (e) {
    console.error("加载用量统计失败:", e);
    if (forceRefresh || !hasAnyData.value) MessagePlugin.warning(t("usage.refreshFailed"));
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
};

const handleRefresh = () => {
  dateRange.value = [];
  loadData(true);
};

// 切回本页时自动刷新（页面用 v-show 保活，onMounted 不会再跑）；保留用户已选的日期区间。
// 自动刷新走缓存校验即可，只有右上角手动刷新才传 force 全量重算。
const { autoRefreshing, refreshNow } = usePageRefresh(props.pageApp, "usage", () => loadData(false));

onMounted(refreshNow);
onUnmounted(() => {
  loadSeq++;
  if (frameId) cancelAnimationFrame(frameId);
  if (wakeTimer) clearTimeout(wakeTimer);
});

defineExpose({ loadData });
</script>

<template>
  <div class="usage-page">
    <div class="usage-header">
      <span class="usage-tip">{{ tip || t('usage.defaultTip') }}</span>
      <div class="usage-actions">
        <DateRangePicker
          v-model="dateRange"
          mode="date"
          allow-input
          clearable
          size="small"
          :enable-time-picker="false"
          :presets="datePresets"
          class="usage-date-picker"
          :placeholder="t('usage.datePlaceholder')"
        />
        <Tooltip :content="t('common.refresh')" placement="top">
          <Button size="small" variant="outline" :loading="loading || autoRefreshing" @click="handleRefresh">
            <template #icon><RefreshIcon /></template>
          </Button>
        </Tooltip>
      </div>
    </div>

    <div v-if="!loading && !hasAnyData && emptyHint" class="usage-empty-hint">{{ emptyHint }}</div>

    <!-- 统计卡片 -->
    <div class="stat-cards-row">
      <div v-for="s in stats" :key="s.key" class="stat-card" :class="s.colorClass">
        <Statistic :value="getStatValue(s.key)" :format="formatStat">
          <template #title>
            <span class="stat-title-row">
              <span class="stat-icon-wrap" :style="{ background: s.iconColor + '20', color: s.iconColor }">
                <component :is="s.icon" size="14px" />
              </span>
              <span>{{ t(s.titleKey) }}</span>
            </span>
          </template>
        </Statistic>
      </div>
    </div>

    <!-- 贡献墙（铺满最近 N 周） -->
    <Card :title="t('usage.heatmap')">
      <div v-if="!contentReady || (loading && !hasAnyData)" class="empty-small">
        <Empty :description="t('common.loading')" size="small" />
      </div>
      <div v-else-if="filteredData.contributions.length === 0" class="empty-small">
        <Empty :description="emptyDescription || t('usage.emptyDescription')" size="small" />
      </div>
      <ContributionGrid v-else :contributions="filteredData.contributions" />
    </Card>

    <!-- Token 堆叠柱状图（仅通用统计页）：按模型 / Agent 拆分 -->
    <Card v-if="showChart && contentReady" :title="t('usage.tokenChart')">
      <template #actions>
        <RadioGroup v-model="chartDimension" variant="default-filled" size="small">
          <RadioButton v-for="d in chartDimensions" :key="d.value" :value="d.value">
            {{ t(d.labelKey) }}
          </RadioButton>
        </RadioGroup>
      </template>
      <div v-if="loading && !hasAnyData" class="empty-small">
        <Empty :description="t('common.loading')" size="small" />
      </div>
      <UsageTokenChart
        v-else
        :days="chartDays"
        :dimension="chartDimension"
        :empty-description="emptyDescription || t('usage.emptyDescription')"
      />
    </Card>

    <!-- 模型使用分布（进度条相对最大值） -->
    <Card v-if="contentReady" :title="t('usage.modelDistribution')" class="usage-model-card">
      <template #actions>
        <span v-if="modelHint" class="model-hint">{{ modelHint }}</span>
        <Button v-if="hasMoreModels" size="small" variant="text" @click="showAllModels = !showAllModels">
          <template #icon>
            <component :is="showAllModels ? ChevronUpIcon : ChevronDownIcon" size="14px" />
          </template>
          {{ showAllModels ? t('usage.collapse') : t('usage.viewMore', { count: filteredData.modelStats.length - displayLimit }) }}
        </Button>
      </template>
      <div v-if="loading && !hasAnyData" class="empty-small">
        <Empty :description="t('common.loading')" size="small" />
      </div>
      <div v-else-if="filteredData.modelStats.length === 0" class="empty-small">
        <Empty :description="emptyDescription || t('usage.emptyDescription')" size="small" />
      </div>
      <div v-else class="usage-model-list">
        <div v-for="model in displayedModelStats" :key="model.name" class="usage-model-row">
          <div class="usage-model-bar-track">
            <div class="usage-model-bar" :style="{ width: (model.tokens / maxModelTokens * 100) + '%' }"></div>
          </div>
          <div class="usage-model-row-content">
            <span class="usage-model-row-name">{{ model.name }}</span>
            <Space size="small" class="usage-model-row-stats">
              <span class="usage-model-stat">{{ formatStat(model.tokens) }} tokens</span>
              <span class="usage-model-stat-divider">|</span>
              <span class="usage-model-stat">in {{ formatStat(model.inputTokens) }}</span>
              <span class="usage-model-stat-divider">|</span>
              <span class="usage-model-stat">out {{ formatStat(model.outputTokens) }}</span>
              <template v-if="model.sessions">
                <span class="usage-model-stat-divider">|</span>
                <span class="usage-model-stat">{{ t('usage.sessions', { count: model.sessions }) }}</span>
              </template>
            </Space>
          </div>
        </div>
      </div>
    </Card>
  </div>
</template>
