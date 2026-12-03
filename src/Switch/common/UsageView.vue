<script setup>
// 通用配置统计页：合并各已适配 agent 的使用数据（Claude / OpenCode / Pi / Codex / Kimi / MiniMax /
// DSH / ZCode / Grok / Cline / Command Code）。
// 打开/刷新时先调 collectCommonUsageAsync 从各 agent 采集最新数据落库（后台线程，未安装/无数据的
// agent 自动跳过），再纯读 DB 聚合展示（文档 ccconfig_agent_usage_<agent>_<nativeId>）。
// 快速路径直接纯读 DB 展示上一次落库的合并结果，采集在后台完成后自动刷新。
import { useI18n } from "vue-i18n";
import UsagePage from "../shared/UsagePage.vue";

const { t } = useI18n();

// 首屏只读一次历史；重统计在同一 worker 任务里完成后顺带返回合并结果，避免再排一次全量读取。
const fetcher = (force) =>
  window.services.collectCommonUsageAsync(force, true);

// 快速路径：纯读 DB 合并（不触发任何采集），合并动作也在后台线程执行
const quickFetcher = () => window.services.readCommonUsageAsync();
</script>

<template>
  <UsagePage
    page-app="common"
    :tip="t('usage.commonTip')"
    :fetcher="fetcher"
    :quick-fetcher="quickFetcher"
    :empty-description="t('usage.emptyDescription')"
    :empty-hint="t('usage.commonEmptyHint')"
    show-chart
  />
</template>
