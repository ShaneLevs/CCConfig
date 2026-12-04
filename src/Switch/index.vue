<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from "vue";
import { useI18n } from "vue-i18n";
import { Button, Dropdown, Dialog, RadioGroup, RadioButton } from "tdesign-vue-next";
import { ChevronDownIcon, SettingIcon } from "tdesign-icons-vue-next";
import ConfigView from "./claude/ConfigView.vue";
import UsageView from "./claude/UsageView.vue";
import McpView from "./claude/McpView.vue";
import SkillView from "./claude/SkillView.vue";
import PluginView from "./claude/PluginView.vue";
import OpenCodeConfigView from "./opencode/ConfigView.vue";
import PiConfigView from "./pi/ConfigView.vue";
import PiMcpView from "./pi/McpView.vue";
import PiSkillView from "./pi/SkillView.vue";
import PiPluginView from "./pi/PluginView.vue";
import PiUsageView from "./pi/UsageView.vue";
import OpenCodeMcpView from "./opencode/McpView.vue";
import OpenCodePluginView from "./opencode/PluginView.vue";
import OpenCodeSkillView from "./opencode/SkillView.vue";
import OpenCodeUsageView from "./opencode/UsageView.vue";
import OmpConfigView from "./omp/ConfigView.vue";
import OmpUsageView from "./omp/UsageView.vue";
import ReasonixConfigView from "./reasonix/ConfigView.vue";
import ReasonixUsageView from "./reasonix/UsageView.vue";
import CodexConfigView from "./codex/ConfigView.vue";
import CodexUsageView from "./codex/UsageView.vue";
import KimiConfigView from "./kimi/ConfigView.vue";
import KimiUsageView from "./kimi/UsageView.vue";
import MinimaxConfigView from "./minimax/ConfigView.vue";
import MinimaxUsageView from "./minimax/UsageView.vue";
import QoderConfigView from "./qoder/ConfigView.vue";
import ZcodeConfigView from "./zcode/ConfigView.vue";
import ZcodeUsageView from "./zcode/UsageView.vue";
import HermesConfigView from "./hermes/ConfigView.vue";
import DshConfigView from "./dsh/ConfigView.vue";
import DshUsageView from "./dsh/UsageView.vue";
import GrokConfigView from "./grok/ConfigView.vue";
import GrokMcpView from "./grok/McpView.vue";
import GrokSkillView from "./grok/SkillView.vue";
import GrokUsageView from "./grok/UsageView.vue";
import ClineConfigView from "./cline/ConfigView.vue";
import ClineMcpView from "./cline/McpView.vue";
import ClineSkillView from "./cline/SkillView.vue";
import ClineUsageView from "./cline/UsageView.vue";
import CommandCodeConfigView from "./commandcode/ConfigView.vue";
import CommandCodeMcpView from "./commandcode/McpView.vue";
import CommandCodeSkillView from "./commandcode/SkillView.vue";
import CommandCodeTasteView from "./commandcode/TasteView.vue";
import CommandCodeUsageView from "./commandcode/UsageView.vue";
import CommonConfigView from "./common/ConfigView.vue";
import CommonMcpView from "./common/McpView.vue";
import CommonSkillView from "./common/SkillView.vue";
import CommonAutoRouteView from "./common/AutoRouteView.vue";
import CommonSubscriptionsView from "./common/SubscriptionsView.vue";
import CommonUsageView from "./common/UsageView.vue";
import AppTabBar from "../components/AppTabBar.vue";
import AgentVisibilitySettings from "../components/AgentVisibilitySettings.vue";
import GeneralSettings from "../components/GeneralSettings.vue";
import ClientSettings from "../components/ClientSettings.vue";
import AboutSettings from "../components/AboutSettings.vue";
import AgentSideRail from "../components/AgentSideRail.vue";
import OverlayScrollbar from "../components/OverlayScrollbar.vue";
import { useAppContext } from "../composables/useAppContext";
import { useAutoRouteStatus } from "../composables/useAutoRouteStatus";
import { useAppUpdate } from "../composables/useAppUpdate";
import { useAgentVisibility } from "../composables/useAgentVisibility";
import { providePageContext } from "../composables/usePageRefresh";
import { APP_TABS, DEEP_LINK_ROUTES } from "./appTabs";

const props = defineProps({
  route: String,
  payload: String,
});

const { t } = useI18n();
const { activeApp, setActiveApp } = useAppContext();
const { AGENT_META, appDropdownOptions, toggleAgentVisibility, visibleAgents } = useAgentVisibility();

// 自动网关开启状态（每次进入插件从 DB 重读，之后由 AutoRouteView 开关同步）
const { refreshAutoRouteEnabled } = useAutoRouteStatus();

// 设置弹窗页签：general = 通用（语言 + 主题 + 深色背景特效），agents = Agent 显示，
// client = 客户端专属（仅桌面版），about = 关于
const settingsTab = ref("general");
// 桌面版 bridge 在 Vue 挂载前就给 <html> 打了 is-desktop，uTools 版没有这个类
const isDesktop = document.documentElement.classList.contains("is-desktop");
// 页面级空白区域的拖动（页面根 / 内容容器）只在 macOS 桌面版启用：
// 那里是 overlay 透明标题栏，标题栏高度的留白也属于页面。Windows 保留原生标题栏，
// 沿用原有「只有标题行可拖」的行为。
const ownsWindowDrag =
  isDesktop && !document.documentElement.classList.contains("is-windows");
const { hasUpdate, check: checkForUpdate } = useAppUpdate();
// 弹窗尺寸固定（宽度写在模板里，高度见 .settings-body）：切换页签不再改弹窗大小，
// 各页签内容在固定高度内自适应（超出则内容区滚动）。
const showSettings = ref(false);

// 左侧 agent 快速切换栏：窗口 ≥ 1000px（= 800 + 2×100）时显示；此时侧栏+内容总占位
// 964px（152+12+800），整体居中后两侧各剩 18px。显示时隐藏头部下拉（菜单变成侧栏）。
// 800 须与 .container 的 --content-max 同步。
const AGENT_RAIL_MIN_GAP = 100;
const showAgentRail = ref(false);
const updateAgentRail = () => {
  showAgentRail.value = (window.innerWidth - 800) / 2 >= AGENT_RAIL_MIN_GAP;
};

// 图标位于 public/ 目录：必须用 BASE_URL 前缀拼接（base: './' 打包后为相对路径）
const ASSET_BASE = import.meta.env.BASE_URL;

const activeTab = ref("config");
// 各页面视图通过 usePageRefresh 订阅：切到自己的 agent + 页签时自动刷新一次
providePageContext(activeTab);
const skillViewRef = ref(null);
const ocSkillViewRef = ref(null);
const commonSkillViewRef = ref(null);
const piPluginViewRef = ref(null);
const commandCodeSkillViewRef = ref(null);
// 深链路由 → 子视图 ref 查找表
const deepLinkRefs = { skillViewRef, ocSkillViewRef, commonSkillViewRef, piPluginViewRef, commandCodeSkillViewRef };

// 记录哪些应用已被激活过，激活后保留组件不销毁，避免 v-show 导致热力图宽度计算为 0
const activatedApps = ref(new Set(["claude"]));

const ensureAppActivated = (app) => {
  if (!activatedApps.value.has(app)) {
    activatedApps.value.add(app);
  }
};

// 初始化当前应用为已 activated
ensureAppActivated(activeApp.value);

const isAppReady = (app) => activatedApps.value.has(app);

// 记录每个应用下已访问过的标签页，首次访问后保持组件不销毁
const visitedTabs = ref(new Set(["claude:config"]));

const markTabVisited = (app, tab) => {
  visitedTabs.value.add(`${app}:${tab}`);
};

const isTabVisited = (app, tab) => visitedTabs.value.has(`${app}:${tab}`);

// 已访问和已挂载分开：顶部高亮先按 activeTab 提交，统计页再延后一帧挂载。
// 统计页首次要创建 365 格热力图、图表和卡片；若与点击落在同一轮 render，
// uTools WebView 会等大 DOM 建完才绘制，表现为顶栏仍停在旧高亮。
const mountedTabs = ref(new Set(["claude:config"]));
let mountFrame = 0;
let mountTimer = 0;

const isTabMounted = (app, tab) => mountedTabs.value.has(`${app}:${tab}`);

const mountVisitedTabsAfterPaint = () => {
  if (mountFrame) cancelAnimationFrame(mountFrame);
  if (mountTimer) clearTimeout(mountTimer);
  const commit = () => {
    mountFrame = 0;
    mountTimer = 0;
    if (mountedTabs.value.size === visitedTabs.value.size) return;
    mountedTabs.value = new Set(visitedTabs.value);
  };
  if (typeof requestAnimationFrame === "function") {
    mountFrame = requestAnimationFrame(() => {
      mountTimer = setTimeout(commit, 0);
    });
  } else {
    mountTimer = setTimeout(commit, 0);
  }
};

// 标签页/应用切换时自动标记已访问，保持组件不销毁
watch([activeTab, activeApp], () => {
  markTabVisited(activeApp.value, activeTab.value);
  mountVisitedTabsAfterPaint();
});

const appLabel = computed(
  () =>
    (activeApp.value === "common" ? t("agents.common") : AGENT_META[activeApp.value]?.name) ||
    t("agents.common")
);

// 页标题后缀：页签的 titleKey（按钮文案 labelKey 之外的完整标题）
const pageTitleSuffix = computed(() => {
  const tab = (APP_TABS[activeApp.value] || []).find((item) => item.key === activeTab.value);
  return tab?.titleKey ? t(tab.titleKey) : t("nav.title.configSwitch");
});

const pageTitle = computed(() => `${appLabel.value} ${pageTitleSuffix.value}`);

const switchApp = (app) => {
  if (activeApp.value !== app) {
    setActiveApp(app);
    activeTab.value = "config";
    ensureAppActivated(app);
    // 切到新应用后，触发一次 resize 让热力图重新计算宽度
    nextTick(() => window.dispatchEvent(new Event("resize")));
  }
};

// 当前 agent 被隐藏（设置弹窗里取消勾选）→ 自动回到「通用」，不滞留在已隐藏的页面
watch(
  visibleAgents,
  (val) => {
    if (!val) return;
    if (activeApp.value !== "common" && !val[activeApp.value]) switchApp("common");
  },
  { deep: true }
);

const handleAppSelect = (data) => {
  const app = typeof data === "object" ? data.value : data;
  switchApp(app);
};

onMounted(() => {
  refreshAutoRouteEnabled();
  updateAgentRail();
  window.addEventListener("resize", updateAgentRail);
  // Rust 的 show_main 在真正打开主窗口时派发该事件（含首次显示）。
  window.addEventListener("ccconfig-main-shown", checkForUpdate);

  // 根据入口命令预选对应应用
  const appMap = {
    claudeConfig: "claude",
    opencodeConfig: "opencode",
    piConfig: "pi",
    ompConfig: "omp",
    reasonixConfig: "reasonix",
    codexConfig: "codex",
    kimiConfig: "kimi",
    minimaxConfig: "minimax",
    qoderConfig: "qoder",
    zcodeConfig: "zcode",
    hermesConfig: "hermes",
    dshConfig: "dsh",
    grokConfig: "grok",
    clineConfig: "cline",
    commandcodeConfig: "commandcode",
    commonConfig: "common",
  };
  if (appMap[props.route]) {
    setActiveApp(appMap[props.route]);
    ensureAppActivated(appMap[props.route]);
    // 入口路由进入被隐藏的 agent 时自动显示，避免「回不去」死锁
    if (visibleAgents.value && !visibleAgents.value[appMap[props.route]]) {
      toggleAgentVisibility(appMap[props.route], true);
    }
  }

  // 安装类深链：切到目标应用/页签后调用子视图暴露的安装方法
  const deepLink = DEEP_LINK_ROUTES.find((r) => r.route === props.route && props.payload);
  if (deepLink) {
    setActiveApp(deepLink.app);
    ensureAppActivated(deepLink.app);
    markTabVisited(deepLink.app, deepLink.tab);
    activeTab.value = deepLink.tab;
    setTimeout(() => {
      const comp = deepLinkRefs[deepLink.refKey]?.value;
      if (comp) {
        comp[deepLink.method](props.payload);
      }
    }, 100);
  }
});

onUnmounted(() => {
  if (mountFrame) cancelAnimationFrame(mountFrame);
  if (mountTimer) clearTimeout(mountTimer);
  window.removeEventListener("resize", updateAgentRail);
  window.removeEventListener("ccconfig-main-shown", checkForUpdate);
});
</script>

<template>
  <!-- 拖动区不要做成 fixed 浮层：浮层会盖住滚动到顶部的内容并吞掉点击。
       这里交给 Tauri 内置 drag.js（data-tauri-drag-region）按事件目标判定：
       无值 = 只有直接点在容器空白处才拖动，点在子元素上不拖动；"deep" = 整棵子树。
       页面根与内容容器都标上无值区域，顶部留白 / 卡片间隙仍可拖窗口，
       内容区元素（含滚动到顶部的按钮、输入框）照常收到点击。uTools 不认这个属性，无副作用。 -->
  <div class="page" :data-tauri-drag-region="ownsWindowDrag ? '' : null">
    <!-- 侧栏与内容同级组成 flex 行整体居中；进出场动画见样式 .rail-* -->
    <Transition name="rail">
      <AgentSideRail v-if="showAgentRail" @select="switchApp" />
    </Transition>
    <div class="container" :data-tauri-drag-region="ownsWindowDrag ? '' : null">
      <!-- 顶部标题行整棵子树可拖：内部按钮是 clickable 元素会自动阻断，
           TDesign 下拉触发器额外标 false。 -->
      <div class="header" data-tauri-drag-region="deep">
        <div class="header-left">
          <img
            :src="activeApp === 'common' ? `${ASSET_BASE}gen.svg` : AGENT_META[activeApp]?.icon"
            alt="logo"
            class="logo"
          />
          <!-- 可点击元素内部禁掉拖拽区域，否则点击会被拖动吞掉。
               另外注释不能放进 Dropdown 的默认插槽：TDesign 取插槽第一个节点当触发器，
               开发模式保留注释时触发器会变成注释节点，名称整块丢失。 -->
          <Transition name="app-select">
            <Dropdown
              v-show="!showAgentRail"
              :options="appDropdownOptions"
              :min-column-width="160"
              @click="handleAppSelect"
            >
              <span class="app-selector" data-tauri-drag-region="false">
                {{ appLabel }} <ChevronDownIcon size="16px" />
              </span>
            </Dropdown>
          </Transition>
          <span class="page-title">{{ pageTitleSuffix }}</span>
          <span class="settings-btn-wrap">
            <Button
              shape="circle"
              variant="text"
              theme="default"
              class="settings-btn"
              @click="showSettings = true"
            >
              <template #icon><SettingIcon /></template>
            </Button>
            <span v-if="hasUpdate" class="settings-update-dot" />
          </span>
        </div>
        <div class="header-right">
          <AppTabBar :app="activeApp" v-model:active-tab="activeTab" />
        </div>
      </div>

      <!-- 通用配置 views -->
      <template v-if="isAppReady('common')">
        <CommonConfigView v-if="activeApp === 'common' && activeTab === 'config'" />
        <CommonMcpView
          v-if="isTabVisited('common', 'mcp')"
          v-show="activeApp === 'common' && activeTab === 'mcp'"
        />
        <CommonSkillView
          v-if="isTabVisited('common', 'skill')"
          v-show="activeApp === 'common' && activeTab === 'skill'"
          ref="commonSkillViewRef"
        />
        <CommonAutoRouteView
          v-if="isTabVisited('common', 'autoroute')"
          v-show="activeApp === 'common' && activeTab === 'autoroute'"
        />
        <CommonSubscriptionsView
          v-if="isTabVisited('common', 'subscription')"
          v-show="activeApp === 'common' && activeTab === 'subscription'"
          :active-tab="activeTab"
        />
        <CommonUsageView
          v-if="isTabVisited('common', 'usage') && isTabMounted('common', 'usage')"
          v-show="activeApp === 'common' && activeTab === 'usage'"
        />
      </template>

      <!-- Claude Code views：已访问的标签页用 v-show 保持挂载，避免重复加载 -->
      <template v-if="isAppReady('claude')">
        <ConfigView v-if="activeApp === 'claude' && activeTab === 'config'" />
        <UsageView
          v-if="isTabVisited('claude', 'usage') && isTabMounted('claude', 'usage')"
          v-show="activeApp === 'claude' && activeTab === 'usage'"
        />
        <McpView
          v-if="isTabVisited('claude', 'mcp')"
          v-show="activeApp === 'claude' && activeTab === 'mcp'"
        />
        <SkillView
          v-if="isTabVisited('claude', 'skill')"
          v-show="activeApp === 'claude' && activeTab === 'skill'"
          ref="skillViewRef"
        />
        <PluginView
          v-if="isTabVisited('claude', 'plugin')"
          v-show="activeApp === 'claude' && activeTab === 'plugin'"
        />
      </template>

      <!-- Pi Agent views -->
      <template v-if="isAppReady('pi')">
        <PiConfigView v-if="activeApp === 'pi' && activeTab === 'config'" />
        <PiUsageView
          v-if="isTabVisited('pi', 'usage') && isTabMounted('pi', 'usage')"
          v-show="activeApp === 'pi' && activeTab === 'usage'"
        />
        <PiMcpView
          v-if="isTabVisited('pi', 'mcp')"
          v-show="activeApp === 'pi' && activeTab === 'mcp'"
        />
        <PiSkillView
          v-if="isTabVisited('pi', 'skill')"
          v-show="activeApp === 'pi' && activeTab === 'skill'"
        />
        <PiPluginView
          v-if="isTabVisited('pi', 'plugin')"
          v-show="activeApp === 'pi' && activeTab === 'plugin'"
          ref="piPluginViewRef"
        />
      </template>

      <!-- OpenCode views -->
      <template v-if="isAppReady('opencode')">
        <OpenCodeConfigView v-if="activeApp === 'opencode' && activeTab === 'config'" />
        <OpenCodeMcpView
          v-if="isTabVisited('opencode', 'mcp')"
          v-show="activeApp === 'opencode' && activeTab === 'mcp'"
        />
        <OpenCodeSkillView
          v-if="isTabVisited('opencode', 'skill')"
          v-show="activeApp === 'opencode' && activeTab === 'skill'"
          ref="ocSkillViewRef"
        />
        <OpenCodePluginView
          v-if="isTabVisited('opencode', 'plugin')"
          v-show="activeApp === 'opencode' && activeTab === 'plugin'"
        />
        <OpenCodeUsageView
          v-if="isTabVisited('opencode', 'usage') && isTabMounted('opencode', 'usage')"
          v-show="activeApp === 'opencode' && activeTab === 'usage'"
        />
      </template>

      <!-- omp views -->
      <template v-if="isAppReady('omp')">
        <OmpConfigView v-if="activeApp === 'omp' && activeTab === 'config'" />
        <OmpUsageView
          v-if="isTabVisited('omp', 'usage') && isTabMounted('omp', 'usage')"
          v-show="activeApp === 'omp' && activeTab === 'usage'"
        />
      </template>

      <!-- Reasonix views（模型配置 + 使用统计） -->
      <template v-if="isAppReady('reasonix')">
        <ReasonixConfigView v-if="activeApp === 'reasonix' && activeTab === 'config'" />
        <ReasonixUsageView
          v-if="isTabVisited('reasonix', 'usage') && isTabMounted('reasonix', 'usage')"
          v-show="activeApp === 'reasonix' && activeTab === 'usage'"
        />
      </template>

      <!-- Codex views（模型配置 + 使用统计） -->
      <template v-if="isAppReady('codex')">
        <CodexConfigView v-if="activeApp === 'codex' && activeTab === 'config'" />
        <CodexUsageView
          v-if="isTabVisited('codex', 'usage') && isTabMounted('codex', 'usage')"
          v-show="activeApp === 'codex' && activeTab === 'usage'"
        />
      </template>

      <!-- Kimi views（模型配置 + 使用统计） -->
      <template v-if="isAppReady('kimi')">
        <KimiConfigView v-if="activeApp === 'kimi' && activeTab === 'config'" />
        <KimiUsageView
          v-if="isTabVisited('kimi', 'usage') && isTabMounted('kimi', 'usage')"
          v-show="activeApp === 'kimi' && activeTab === 'usage'"
        />
      </template>

      <!-- MiniMax Code views（模型配置 + 使用统计） -->
      <template v-if="isAppReady('minimax')">
        <MinimaxConfigView v-if="activeApp === 'minimax' && activeTab === 'config'" />
        <MinimaxUsageView
          v-if="isTabVisited('minimax', 'usage') && isTabMounted('minimax', 'usage')"
          v-show="activeApp === 'minimax' && activeTab === 'usage'"
        />
      </template>

      <!-- Qoder views（仅模型配置） -->
      <template v-if="isAppReady('qoder')">
        <QoderConfigView v-if="activeApp === 'qoder' && activeTab === 'config'" />
      </template>

      <!-- ZCode views（模型配置 + 使用统计） -->
      <template v-if="isAppReady('zcode')">
        <ZcodeConfigView v-if="activeApp === 'zcode' && activeTab === 'config'" />
        <ZcodeUsageView
          v-if="isTabVisited('zcode', 'usage') && isTabMounted('zcode', 'usage')"
          v-show="activeApp === 'zcode' && activeTab === 'usage'"
        />
      </template>

      <!-- Hermes views（仅模型配置） -->
      <template v-if="isAppReady('hermes')">
        <HermesConfigView v-if="activeApp === 'hermes' && activeTab === 'config'" />
      </template>

      <!-- Grok Build views（模型配置 + MCP + Skill + 使用统计） -->
      <template v-if="isAppReady('grok')">
        <GrokConfigView v-if="activeApp === 'grok' && activeTab === 'config'" />
        <GrokMcpView
          v-if="isTabVisited('grok', 'mcp')"
          v-show="activeApp === 'grok' && activeTab === 'mcp'"
        />
        <GrokSkillView
          v-if="isTabVisited('grok', 'skill')"
          v-show="activeApp === 'grok' && activeTab === 'skill'"
        />
        <GrokUsageView
          v-if="isTabVisited('grok', 'usage') && isTabMounted('grok', 'usage')"
          v-show="activeApp === 'grok' && activeTab === 'usage'"
        />
      </template>

      <!-- Cline views（供应商 / 模型 + MCP + Skill + 使用统计） -->
      <template v-if="isAppReady('cline')">
        <ClineConfigView v-if="activeApp === 'cline' && activeTab === 'config'" />
        <ClineMcpView
          v-if="isTabVisited('cline', 'mcp')"
          v-show="activeApp === 'cline' && activeTab === 'mcp'"
        />
        <ClineSkillView
          v-if="isTabVisited('cline', 'skill')"
          v-show="activeApp === 'cline' && activeTab === 'skill'"
        />
        <ClineUsageView
          v-if="isTabVisited('cline', 'usage') && isTabMounted('cline', 'usage')"
          v-show="activeApp === 'cline' && activeTab === 'usage'"
        />
      </template>

      <!-- Command Code views（模型配置 + MCP + Skill + Taste + 使用统计） -->
      <template v-if="isAppReady('commandcode')">
        <CommandCodeConfigView v-if="activeApp === 'commandcode' && activeTab === 'config'" />
        <CommandCodeMcpView
          v-if="isTabVisited('commandcode', 'mcp')"
          v-show="activeApp === 'commandcode' && activeTab === 'mcp'"
        />
        <CommandCodeSkillView
          v-if="isTabVisited('commandcode', 'skill')"
          v-show="activeApp === 'commandcode' && activeTab === 'skill'"
          ref="commandCodeSkillViewRef"
        />
        <CommandCodeTasteView
          v-if="isTabVisited('commandcode', 'taste')"
          v-show="activeApp === 'commandcode' && activeTab === 'taste'"
        />
        <CommandCodeUsageView
          v-if="isTabVisited('commandcode', 'usage') && isTabMounted('commandcode', 'usage')"
          v-show="activeApp === 'commandcode' && activeTab === 'usage'"
        />
      </template>

      <!-- DSH views（DeepSeek Harness：模型配置 + 使用统计） -->
      <template v-if="isAppReady('dsh')">
        <DshConfigView v-if="activeApp === 'dsh' && activeTab === 'config'" />
        <DshUsageView
          v-if="isTabVisited('dsh', 'usage') && isTabMounted('dsh', 'usage')"
          v-show="activeApp === 'dsh' && activeTab === 'usage'"
        />
      </template>

      <Dialog
        v-model:visible="showSettings"
        :header="t('settings.title')"
        :footer="false"
        width="min(720px, 92vw)"
        placement="center"
      >
        <div class="settings-body">
          <RadioGroup v-model="settingsTab" variant="default-filled" size="small" class="settings-tabs">
            <RadioButton value="general">{{ t('settings.tab.general') }}</RadioButton>
            <RadioButton value="agents">{{ t('settings.tab.agents') }}</RadioButton>
            <RadioButton v-if="isDesktop" value="client">{{ t('settings.tab.client') }}</RadioButton>
            <RadioButton value="about">
              <span class="settings-tab-label">
                {{ t('settings.tab.about') }}
                <span v-if="hasUpdate" class="settings-tab-dot" aria-hidden="true" />
              </span>
            </RadioButton>
          </RadioGroup>

          <div class="settings-content">
            <GeneralSettings v-if="settingsTab === 'general'" />
            <AgentVisibilitySettings v-else-if="settingsTab === 'agents'" />
            <ClientSettings v-else-if="settingsTab === 'client'" />
            <AboutSettings v-else-if="settingsTab === 'about'" />
          </div>
        </div>
      </Dialog>
    </div>
    <!-- 页面级浮层滚动条：不占布局宽度，避免切换页面时内容左右跳 -->
    <OverlayScrollbar />
  </div>
</template>

<style scoped>
.page {
  /* 侧栏出现时与内容组成 flex 行整体居中：侧栏挂载/卸载由 .rail-* 的 margin 过渡驱动，
     flex 每帧重排自然带动内容让位/复位，无需另行计算位移 */
  --rail-total: 164px; /* 侧栏宽 152 + 与内容间距 12（gap），rail 动画整块抵消用 */
  display: flex;
  justify-content: center;
  align-items: flex-start;
  gap: 12px;
  min-height: 100vh;
}
.container {
  /* 限宽：窗口过宽时页面不再无限拉伸，两侧留空透出玻璃/特效背景；
     水平居中由 .page 的 flex 承担；--content-max 与 updateAgentRail 里的 800 同步（显示阈值口径） */
  --content-max: 800px;
  width: 100%;
  max-width: var(--content-max);
  /* 顶部内边距里含桌面版 overlay 标题栏高度（uTools 版为 0），见 main.css 的 --cc-desktop-titlebar */
  padding: calc(10px + var(--cc-desktop-titlebar, 0px)) 20px 10px;
  min-height: 100vh;
  box-sizing: border-box;
  /* 玻璃背景：不涂色，透出 uTools 8 宿主窗口的原生亚克力模糊（与底栏同源） */
  background: transparent;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.header-right {
  display: flex;
  align-items: center;
}
.header .logo {
  width: 32px;
  height: 32px;
  border-radius: var(--td-radius-default);
}
.page-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--td-text-color-primary);
  line-height: 1;
}
.opencode-static-title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 500;
  color: var(--td-text-color-primary);
  padding: 0 8px;
}

.app-selector {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
  font-size: 16px;
  font-weight: 600;
  color: var(--td-text-color-primary);
  padding: 4px 8px;
  border-radius: var(--td-radius-default);
  transition: background-color 0.2s;
  user-select: none;
  /* 不设固定 min-width，宽度跟随选中文本自适应（omp 短文本时不留大空隙） */
}
.app-selector:hover {
  background-color: var(--td-bg-color-container-hover);
}

.settings-btn-wrap {
  position: relative;
  display: inline-flex;
}
.settings-btn {
  color: var(--td-text-color-secondary);
}
.settings-btn:hover {
  color: var(--td-brand-color);
}
/* 固定高度：页签栏常驻，内容区自己滚（切换页签时弹窗尺寸不变，内容自适应） */
.settings-body {
  display: flex;
  flex-direction: column;
  /* 上限 560px，短窗口下按视口收缩；两者都是「与页签无关」的固定值 */
  height: min(560px, 68vh);
}
.settings-tabs {
  flex-shrink: 0;
  margin-bottom: 12px;
}
.settings-tab-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.settings-tab-dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--td-error-color);
}
.settings-update-dot {
  position: absolute;
  top: 1px;
  right: 1px;
  width: 8px;
  height: 8px;
  border: 1.5px solid var(--td-bg-color-container);
  border-radius: 50%;
  background: var(--td-error-color);
  box-sizing: border-box;
  pointer-events: none;
  z-index: 2;
}
.settings-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  /* 浮层滚动策略与页面一致时不做特殊处理，这里留出滑块空间避免内容左右抖 */
  padding-right: 4px;
}

/* 侧栏进出场：margin-left 从 -(侧栏+间距) 过渡到 0，flex 每帧重排带动内容平滑让位/复位，
   叠加淡入淡出与小位移，消除挂载/卸载瞬间的布局跳变 */
.rail-enter-active,
.rail-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease, margin-left 0.22s ease;
}
.rail-enter-from,
.rail-leave-to {
  opacity: 0;
  transform: translateX(-8px);
  margin-left: calc(-1 * var(--rail-total));
}

/* 侧栏出现时头部下拉淡出（菜单变成侧栏），窗口变窄时淡回 */
.app-select-enter-active,
.app-select-leave-active {
  transition: opacity 0.18s ease;
}
.app-select-enter-from,
.app-select-leave-to {
  opacity: 0;
}
</style>

<!-- 全局样式：Dropdown 弹窗（teleport 到 body，scoped 无法覆盖） -->
<style>
/* 切换器下拉：图标 + 名称 */
.app-dropdown-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.app-dropdown-option__icon {
  width: 18px;
  height: 18px;
  flex: none;
  object-fit: contain;
  border-radius: 4px;
}
:root[theme-mode="dark"] .t-dropdown {
  background-color: var(--td-bg-color-container);
  border-color: var(--td-component-border);
}
:root[theme-mode="dark"] .t-dropdown__item {
  color: var(--td-text-color-primary);
}
:root[theme-mode="dark"] .t-dropdown__item:hover {
  background-color: var(--td-bg-color-container-hover);
}
:root[theme-mode="dark"]
  .t-dropdown__item--theme-default.t-dropdown__item--active {
  color: var(--td-brand-color);
  background-color: var(--td-brand-color-light);
}
:root[theme-mode="dark"] .t-popup__content {
  background: var(--td-bg-color-container);
}
</style>
