<script setup>

import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";
import {
  Empty, Button, Tag, Space, Tooltip, MessagePlugin, Popconfirm,
  Dialog, Input, Select, Loading,
} from "tdesign-vue-next";
import {
  RefreshIcon, AddIcon, EditIcon, DeleteIcon, LoginIcon, LinkIcon, CheckCircleFilledIcon,
  FolderAddIcon, CloseIcon,
} from "tdesign-icons-vue-next";
import { useAppContext } from "../../composables/useAppContext";
import { usePageRefresh } from "../../composables/usePageRefresh";
import "./styles/SubscriptionsView.css";

const { t } = useI18n();

// activeTab 由 index.vue 传入（与 v-model:active-tab 同一个 ref），用来判断本页是否可见：
// 已访问的页签用 v-if + v-show 保持挂载，组件不重建，需要靠它触发重读。
const props = defineProps({
  activeTab: { type: String, default: "config" },
});

// 「订阅」：用户手动添加已订阅的第三方服务（目前是 open-design），插件用自己的登录态查用量。
// getSubscriptions() 返回的快照不含 Cookie 原文；Cookie 由 preload 从本机浏览器读一次、
// 加密存进 DB，之后刷新只读库。所以这里有两条不同的动作：
//   刷新用量 = 用已存的 Cookie 打接口（refreshSubscription）
//   重新登录 = 重新读浏览器 Cookie（reloginSubscription），只在登录态过期时需要

const items = ref([]);
const loading = ref(false);
const refreshingAll = ref(false);
const busyId = ref("");
const consentEnabled = ref(false);
const consentAnswered = ref(false);
const showPrivacy = ref(false);
const privacyReadonly = ref(false);

const loadConsent = () => {
  try {
    const state = window.services.getSubscriptionConsent?.() || {};
    consentEnabled.value = !!state.enabled;
    consentAnswered.value = !!state.answered;
  } catch (e) {
    consentEnabled.value = false;
    consentAnswered.value = false;
  }
};

const onConsentChanged = (event) => {
  const state = event?.detail || {};
  if (typeof state.enabled === 'boolean') consentEnabled.value = state.enabled;
  if (typeof state.answered === 'boolean') consentAnswered.value = state.answered;
};

const openPrivacy = () => {
  privacyReadonly.value = true;
  showPrivacy.value = true;
};

const openConsent = () => {
  privacyReadonly.value = false;
  showPrivacy.value = true;
};

const acceptConsent = () => {
  if (!privacyReadonly.value) {
    try {
      const state = window.services.setSubscriptionConsent?.(true) || { enabled: true, answered: true };
      consentEnabled.value = !!state.enabled;
      consentAnswered.value = true;
      window.dispatchEvent(new CustomEvent('ccconfig:subscription-consent-changed', { detail: state }));
      refreshNow();
    } catch (e) {
      MessagePlugin.error(e.message || t("common.saveFailed"));
    }
  }
  showPrivacy.value = false;
};

const declineConsent = () => {
  if (!privacyReadonly.value) {
    try {
      const state = window.services.setSubscriptionConsent?.(false) || { enabled: false, answered: true };
      consentEnabled.value = !!state.enabled;
      consentAnswered.value = true;
      window.dispatchEvent(new CustomEvent('ccconfig:subscription-consent-changed', { detail: state }));
    } catch (e) {
      MessagePlugin.error(e.message || t("common.saveFailed"));
    }
  }
  showPrivacy.value = false;
};

const loadSubscriptions = () => {
  try {
    items.value = window.services.getSubscriptions() || [];
  } catch (e) {
    console.error("读取订阅列表失败:", e);
    items.value = [];
  }
};

// 进页面顺手刷新一遍（服务层有自己的 5 分钟节流，不会每次都打接口）
// 注意 refreshSubscriptions 是异步方法（桌面版 bridge 返回 Promise），必须 await。
const refreshAll = async (force = false) => {
  if (!consentEnabled.value) {
    openConsent();
    return;
  }
  refreshingAll.value = true;
  try {
    items.value = (await window.services.refreshSubscriptions({ force })) || items.value;
  } catch (e) {
    MessagePlugin.error(t("commonApp.subscription.refreshFailed"));
    loadSubscriptions();
  } finally {
    refreshingAll.value = false;
  }
};

const refreshOne = async (item) => {
  if (!consentEnabled.value) {
    openConsent();
    return;
  }
  busyId.value = item.id;
  try {
    await window.services.refreshSubscription(item.id);
    MessagePlugin.success(t("commonApp.subscription.refreshedToast"));
  } catch (e) {
    // 服务层已把失败原因写进 lastError，列表重新读一遍就能显示
    MessagePlugin.error(t(`commonApp.subscription.error.${e.code || "http"}`));
  } finally {
    busyId.value = "";
    loadSubscriptions();
  }
};

const relogin = async (item) => {
  if (!consentEnabled.value) {
    openConsent();
    return;
  }
  // API Key 型没有可重新读取的浏览器登录态：直接打开编辑框让用户重粘
  if (item.authKind === "apiKey") {
    openEdit(item);
    MessagePlugin.warning(
      item.commonProvider
        ? t("commonApp.subscription.commonKeyReloginHint", { name: item.commonProvider })
        : t("commonApp.subscription.manualKeyReloginHint"),
    );
    return;
  }
  // 手填过 Cookie 的订阅没有「可重新读取的浏览器登录态」→ 不去白扫一遍浏览器（还可能弹钥匙串框），
  // 直接打开编辑弹窗让用户重粘：这是这一类登录态唯一有效的续命方式。
  if (item.cookieSource === "manual") {
    openEdit(item);
    MessagePlugin.warning(t("commonApp.subscription.manualReloginHint"));
    return;
  }
  busyId.value = item.id;
  try {
    await window.services.reloginSubscription(item.id);
    MessagePlugin.success(t("commonApp.subscription.reloginToast"));
  } catch (e) {
    MessagePlugin.error(
      e.code === "not_found"
        ? t("commonApp.subscription.cookieNotFound")
        : t(`commonApp.subscription.error.${e.code || "http"}`),
    );
  } finally {
    busyId.value = "";
    loadSubscriptions();
  }
};

const removeItem = (item) => {
  try {
    items.value = window.services.deleteSubscription(item.id) || [];
    MessagePlugin.success(t("commonApp.subscription.deletedToast"));
  } catch (e) {
    MessagePlugin.error(t("common.deleteFailed"));
  }
};

// ==================== 添加 / 编辑弹窗 ====================

const dialogVisible = ref(false);
const editTarget = ref(null); // null = 新增
const form = ref({ provider: "open-design", label: "", apiKey: "", platformToken: "" });
const providers = ref([]);
// 上一次自动填入的备注名：只有「空着」或「还是自动名」时才跟着服务商一起改，
// 用户自己改过的名字不会被切服务商覆盖掉
const autoLabel = ref("");
// API Key 型供应商（OpenCode Go / Command Code）与 Open Design 的手填 Cookie 同一套：
// 用户粘贴一次，服务层加密存本机；不读本机 Agent 配置。
const currentProvider = computed(
  () => providers.value.find((p) => p.id === form.value.provider) || null,
);
const isApiKeyProvider = computed(() => currentProvider.value?.authKind === "apiKey");
// 可选的第二条凭证（目前只有 DeepSeek 的 platform.deepseek.com 登录态）
const hasPlatformTokenField = computed(() => !!currentProvider.value?.optionalPlatformToken);
// 编辑的是一条「通用配置自动关联」的订阅：Key 不在本机订阅档里，而在通用供应商主数据里
const editFromCommon = computed(() => editTarget.value?.commonProvider || "");
const effectiveApiKey = computed(() => (form.value.apiKey || "").trim());
// 手选的浏览器数据目录（浏览器清单之外的兜底，跟订阅一起存）
const formDirs = ref([]);
// 读取浏览器 Cookie 的结果：idle | reading | found | notfound | stored
const captureState = ref("idle");
const capturedCookie = ref("");
const capturedBrowser = ref("");
// 未命中时的具体原因，用于把「去点钥匙串允许」「换浏览器」等提示区分开
const captureReason = ref("");
// 手动粘贴的 Cookie 头（钥匙串授权拿不到、或想用别的机器的登录态时的兜底）。
// 非空即代表用户明确要覆盖：优先级高于自动读取的结果。
const manualCookie = ref("");

// 真正要存进订阅的 Cookie：手填优先，其次才是自动读取的结果
const effectiveCookie = computed(() => (manualCookie.value || "").trim() || capturedCookie.value);

// 读取请求序号：弹窗关闭 / 换了服务 / 又点了一次「重新读取」时，旧请求回来要丢弃，
// 否则晚到的结果会把新弹窗的状态写成上一个服务商的（captureCookie 现在最多要等 25s）。
let readSeq = 0;
const invalidateRead = () => {
  readSeq += 1;
};

// 弹窗关闭时作废在途的读取：结果回来时状态已经被别处接管（关闭、重新打开）就不该再写
watch(dialogVisible, (visible) => {
  if (!visible) invalidateRead();
});

// 手填框一改就同步状态：填了 → 手填；清空 → 回到浏览器读取 / 未找到（编辑时回到「沿用已保存」）
watch(manualCookie, (val) => {
  if ((val || "").trim()) {
    captureState.value = "manual";
  } else if (captureState.value === "manual") {
    captureState.value = capturedCookie.value ? "found" : editTarget.value ? "stored" : "notfound";
  }
});

watch(effectiveApiKey, (val) => {
  if (val) captureState.value = "manual";
  else if (captureState.value === "manual") {
    captureState.value = editTarget.value && !editTarget.value.cookieExpired ? "stored" : "notfound";
  }
});

const openAdd = () => {
  if (!consentEnabled.value) {
    openConsent();
    return;
  }
  editTarget.value = null;
  const first = providers.value[0]?.id || "open-design";
  form.value = { provider: first, label: autoLabelOf(first), apiKey: "", platformToken: "" };
  autoLabel.value = form.value.label;
  formDirs.value = [];
  invalidateRead();
  capturedCookie.value = "";
  capturedBrowser.value = "";
  manualCookie.value = "";
  captureReason.value = "";
  captureState.value = "idle";
  dialogVisible.value = true;
  // 打开就自动试一次：Cookie 型大多数情况下浏览器还登着；API Key 型直接显示输入框
  readCookie();
};

const openEdit = (item) => {
  if (!consentEnabled.value) {
    openConsent();
    return;
  }
  editTarget.value = item;
  form.value = { provider: item.provider, label: item.label || "", apiKey: "", platformToken: "" };
  // 编辑时不动备注名：沿用用户既有的叫法
  autoLabel.value = "";
  formDirs.value = Array.isArray(item.cookieDirs) ? [...item.cookieDirs] : [];
  invalidateRead();
  capturedCookie.value = "";
  capturedBrowser.value = "";
  manualCookie.value = "";
  captureReason.value = "";
  // 编辑时默认沿用已存的登录态 / API Key（不主动读浏览器，避开不必要的钥匙串弹窗）：
  // 想换就重新读取或重新粘贴；过期了就直接当未找到处理。
  captureState.value = item.cookieExpired ? "notfound" : "stored";
  dialogVisible.value = true;
};

/**
 * 读本机浏览器 Cookie。
 * 服务层现在是异步的（扫描在后台 worker 里跑，未命中时要遍历全部浏览器候选），
 * 这里必须 await：同步取返回值会拿到 Promise，`res.found` 永远是 undefined。
 */
const readCookie = async () => {
  if (!consentEnabled.value) {
    openConsent();
    return;
  }
  // API Key 型没有浏览器登录态可读：沿用已保存的 Key，或等用户粘贴新的
  if (isApiKeyProvider.value) {
    captureState.value = effectiveApiKey.value
      ? "manual"
      : editTarget.value && !editTarget.value.cookieExpired
        ? "stored"
        : "notfound";
    return;
  }
  const seq = ++readSeq;
  const provider = form.value.provider;
  captureState.value = "reading";
  captureReason.value = "";
  try {
    // 编辑时把上次命中的浏览器带上：服务层先查它，命中就不必再扫清单
    const preferred =
      editTarget.value && editTarget.value.cookieSource !== "manual"
        ? editTarget.value.cookieSource || ""
        : "";
    const res =
      (await window.services.captureSubscriptionCookie(provider, {
        customDirs: formDirs.value,
        preferredBrowser: preferred,
      })) || {};
    // 弹窗已关闭 / 换了服务 / 又发起了新的一轮：这一份结果作废，不写任何 state
    if (seq !== readSeq) return;
    if (res.found) {
      capturedCookie.value = res.header;
      capturedBrowser.value = res.browser || "";
    } else {
      capturedCookie.value = "";
      // 未命中原因：超时/扫描失败 > 钥匙串被拒 > 应用绑定加密 > 环境不支持 > 普通未找到
      captureReason.value =
        res.error === "timeout" || res.error === "scan_failed"
          ? "scanFailed"
          : res.keychainBlocked
            ? "keychain"
            : res.appBound
              ? "appBound"
              : res.supported === false
                ? "unsupported"
                : "";
    }
  } catch (e) {
    if (seq !== readSeq) return;
    capturedCookie.value = "";
    console.error("读取登录态失败:", e);
  } finally {
    if (seq === readSeq) {
      // 手填的 Cookie 优先于自动读取的结果：这时不需要「已从某浏览器读到」/「没找到」这类提示
      captureState.value = manualCookie.value.trim()
        ? "manual"
        : capturedCookie.value
          ? "found"
          : "notfound";
    }
  }
};

// 让用户手选浏览器数据目录（预置到 formDirs，读 Cookie 时优先用它）
const pickDir = async () => {
  try {
    const res = (await window.services.pickSubscriptionCookieDir()) || {};
    if (res.canceled) return;
    if (!res.ok) {
      MessagePlugin.error(t(`commonApp.subscription.${res.error === 'no_cookie_db' ? 'dirInvalid' : 'dirPickFailed'}`));
      return;
    }
    if (!formDirs.value.includes(res.dir)) formDirs.value = [...formDirs.value, res.dir];
    MessagePlugin.success(t('commonApp.subscription.dirPicked', { name: res.name || res.dir, count: res.dbCount || 1 }));
    readCookie();
  } catch (e) {
    MessagePlugin.error(t('commonApp.subscription.dirPickFailed'));
  }
};

const removeDir = (dir) => {
  formDirs.value = formDirs.value.filter((d) => d !== dir);
};

const openLogin = () => {
  window.services.openSubscriptionLogin(form.value.provider);
};

const saving = ref(false);

// 平台登录态是可选字段：留空表示沿用已存值
const effectivePlatformToken = computed(() => (form.value.platformToken || "").trim());

const submit = async () => {
  if (!consentEnabled.value) {
    openConsent();
    return;
  }
  // API Key 型：新建必须粘 Key；编辑留空表示只改备注名，粘了才替换
  if (isApiKeyProvider.value || editTarget.value?.authKind === "apiKey") {
    if (!editTarget.value && !effectiveApiKey.value) {
      MessagePlugin.warning(t("commonApp.subscription.apiKeyRequired"));
      return;
    }
    saving.value = true;
    try {
      if (editTarget.value) {
        await window.services.updateSubscription({
          id: editTarget.value.id,
          label: form.value.label,
          apiKey: effectiveApiKey.value || undefined,
          platformToken: effectivePlatformToken.value || undefined,
        });
        MessagePlugin.success(t("commonApp.subscription.savedToast"));
      } else {
        await window.services.addSubscription({
          provider: form.value.provider,
          label: form.value.label,
          apiKey: effectiveApiKey.value,
          platformToken: effectivePlatformToken.value || undefined,
        });
        MessagePlugin.success(t("commonApp.subscription.addedToast"));
      }
      dialogVisible.value = false;
      await refreshAll(true);
    } catch (e) {
      MessagePlugin.error(t(`commonApp.subscription.error.${e.code || "http"}`));
    } finally {
      saving.value = false;
      loadSubscriptions();
    }
    return;
  }
  // 手填了 Cookie 就一定走「写入登录态」的分支（编辑时也一样：用户就是要换登录态）
  const cookie = effectiveCookie.value;
  if (editTarget.value && !cookie) {
    // 只改备注名 / 手选目录，不动 Cookie
    try {
      saving.value = true;
      await window.services.updateSubscription({
        id: editTarget.value.id,
        label: form.value.label,
        cookieDirs: formDirs.value,
      });
      MessagePlugin.success(t("commonApp.subscription.savedToast"));
      dialogVisible.value = false;
      loadSubscriptions();
    } catch (e) {
      MessagePlugin.error(t(`commonApp.subscription.error.${e.code || "http"}`));
    } finally {
      saving.value = false;
    }
    return;
  }
  saving.value = true;
  try {
    if (editTarget.value) {
      await window.services.updateSubscription({
        id: editTarget.value.id,
        label: form.value.label,
        cookie,
        cookieSource: cookie === capturedCookie.value ? capturedBrowser.value : "",
        cookieDirs: formDirs.value,
      });
      MessagePlugin.success(t("commonApp.subscription.savedToast"));
    } else {
      await window.services.addSubscription({
        provider: form.value.provider,
        label: form.value.label,
        cookie,
        cookieSource: cookie === capturedCookie.value ? capturedBrowser.value : "",
        cookieDirs: formDirs.value,
      });
      MessagePlugin.success(t("commonApp.subscription.addedToast"));
    }
    dialogVisible.value = false;
    await refreshAll(true);
  } catch (e) {
    MessagePlugin.error(t(`commonApp.subscription.error.${e.code || "http"}`));
  } finally {
    saving.value = false;
    loadSubscriptions();
  }
};

// ==================== 展示辅助 ====================

const providerOptions = computed(() =>
  providers.value.map((p) => ({ label: p.label, value: p.id })),
);

const windowName = (key) => {
  const known = ["session", "week", "month"];
  return known.includes(key)
    ? t(`commonApp.subscription.window.${key}`)
    : t("commonApp.subscription.window.generic", { key });
};

// 新建时保存按钮是否可用：Cookie 型要有登录态，API Key 型要有 Key
// （平台登录态是可选字段，不参与判断）
const canSave = computed(() =>
  isApiKeyProvider.value ? !!effectiveApiKey.value : !!effectiveCookie.value,
);

// 没有平台登录态时，卡片上的「填写平台登录态」直接打开编辑弹窗定位到该字段
const openPlatformEdit = (item) => openEdit(item);

// 自动备注名 = 服务名：新建时直接填上，切换服务商跟着变；清空则保存时用账号邮箱兜底
const autoLabelOf = (id) => providers.value.find((p) => p.id === id)?.label || "";

// 切换服务商：备注名还是空的、或者还是上一个自动填的名字时，跟着换成新服务的自动名；
// 用户自己改过的名字保持不动。
const onProviderChange = () => {
  const label = (form.value.label || "").trim();
  if (!label || label === autoLabel.value) {
    form.value.label = autoLabelOf(form.value.provider);
    autoLabel.value = form.value.label;
  }
  readCookie();
};

// 「剩余」语义：用户关心的是还剩多少额度，不是已花掉多少。进度条同样按剩余画（越长 = 越充裕），
// 所以阈值要反过来：剩余 ≤10% 危险，≤30% 警告。
const remainingOf = (w) => {
  if (!w) return 0;
  // API Key 型供应商直接给「已用百分比」；credits 型仍按 used/limit 换算
  if (Number.isFinite(Number(w.percent))) {
    return Math.max(0, Math.min(100, Math.round(100 - Number(w.percent))));
  }
  if (!w.limitCredits) return 0;
  const used = Number(w.usedCredits) || 0;
  const limit = Number(w.limitCredits) || 0;
  if (limit <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((limit - used) / limit) * 100)));
};

// 只有 open-design 返回 credits；OpenCode Go / Command Code 只有百分比，不显示点数行
const hasCreditValues = (w) =>
  w &&
  ((w.usedCredits !== null && w.usedCredits !== undefined) ||
    (w.limitCredits !== null && w.limitCredits !== undefined));

const barTheme = (percent) => (percent <= 10 ? "danger" : percent <= 30 ? "warning" : "normal");

// 接口给的是 credits 点数，界面直接显示点数，不再换算成美元
const creditsText = (credits) => {
  if (credits === null || credits === undefined) return "-";
  const n = Number(credits);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

const resetText = (iso) => {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const minutes = Math.round((ts - Date.now()) / 60000);
  if (minutes <= 0) return t("commonApp.subscription.resetSoon");
  if (minutes < 60) return t("commonApp.subscription.resetInMinutes", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t("commonApp.subscription.resetInHours", { n: hours });
  return t("commonApp.subscription.resetInDays", { n: Math.round(hours / 24) });
};

const dateText = (iso) => {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const d = new Date(ts);
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
};

const errorTextOf = (item) => {
  if (!item.lastError) return "";
  return t(`commonApp.subscription.error.${item.lastError}`);
};

const expiredTagOf = (item) =>
  item.authKind === "apiKey"
    ? t("commonApp.subscription.credentialExpiredTag")
    : t("commonApp.subscription.expiredTag");

const expiredHintOf = (item) =>
  item.authKind === "apiKey"
    ? t("commonApp.subscription.credentialExpiredHint")
    : t("commonApp.subscription.expiredHint");

const reloginLabelOf = (item) =>
  item.authKind === "apiKey"
    ? t("commonApp.subscription.updateApiKey")
    : t("commonApp.subscription.relogin");

// 卡片没有标签时整行隐藏，避免留下空白间隙
const hasCardTags = (item) =>
  item.label !== item.providerLabel ||
  !!item.commonProvider ||
  !!item.snapshot?.plan ||
  !!item.cookieExpired;

// ==================== 余额型卡片（DeepSeek） ====================
// 余额、今日、月柱状图、峰谷倒计时。峰谷规则只在 preload（deepseek-schedule.js）一处实现，
// 这里只按 snapshot.peak 显示，并在到点后重新读列表拿翻转后的结论。

const isBalanceItem = (item) => item.snapshot?.billing === "balance";

// 金额统一两位小数；负数（欠费）用 danger 色标出来
const moneyText = (value, currency) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "-";
  const symbol = !currency || currency === "CNY" ? "¥" : `${currency} `;
  return `${symbol}${n.toFixed(2)}`;
};
const isNegativeMoney = (value) => Number(value) < 0;

// 倒计时基准：每 10 秒自增一次，让「x 小时后切换」跟着走
const clockTick = ref(Date.now());
let clockTimer = null;

// 到点后重新读列表（同步、便宜、不联网）：服务层用当前时钟重算 peak
const peakSettled = ref("");
const checkPeakFlip = () => {
  for (const item of items.value) {
    const peak = item.snapshot?.peak;
    if (!peak || !peak.nextChangeAt) continue;
    if (Date.now() < peak.nextChangeAt) continue;
    // 同一条订阅同一轮只补读一次，避免每 10 秒都读
    const key = `${item.id}:${peak.nextChangeAt}`;
    if (peakSettled.value === key) continue;
    peakSettled.value = key;
    loadSubscriptions();
    return;
  }
};

const peakCountdownText = (peak) => {
  if (!peak) return "";
  const ms = Number(peak.nextChangeAt) - clockTick.value;
  if (!Number.isFinite(ms) || ms <= 60000) return t("commonApp.subscription.peakChangeSoon");
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return t("commonApp.subscription.peakChangeInMinutes", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t("commonApp.subscription.peakChangeInHours", { n: hours });
  return t("commonApp.subscription.peakChangeInDays", { n: Math.round(hours / 24) });
};

// 月度区：当月按需缓存。默认展示当前月（快照里已经带了），翻月才走 fetchSubscriptionMonth。
const monthCache = ref({}); // `${id}:${year}-${month}` -> { year, month, cost, days } | { error }
const monthView = ref({}); // id -> { year, month }
const monthLoading = ref(""); // `${id}:${year}-${month}`
const monthKeyOf = (id, year, month) => `${id}:${year}-${String(month).padStart(2, "0")}`;

const currentBeijingMonth = () => {
  // 北京时间与本地时区可能不同（用户在海外）；按月翻页以北京时间为准，与服务层一致
  const shifted = new Date(Date.now() + 8 * 3600 * 1000);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 };
};

const monthStateOf = (item) => {
  const view = monthView.value[item.id] || currentBeijingMonth();
  const current = currentBeijingMonth();
  const isCurrent = view.year === current.year && view.month === current.month;
  if (isCurrent && item.snapshot?.month) {
    const snapMonth = item.snapshot.month;
    return { ...view, isCurrent, data: snapMonth, loading: false, future: false };
  }
  const key = monthKeyOf(item.id, view.year, view.month);
  const cached = monthCache.value[key];
  const future =
    view.year > current.year || (view.year === current.year && view.month > current.month);
  return {
    ...view,
    isCurrent,
    data: cached && !cached.error ? cached : null,
    error: cached?.error || "",
    loading: monthLoading.value === key,
    future,
    // 本月快照里没有 month（平台请求失败）时不能退化成「¥0.00 / 该月没有用量记录」：
    // 那是编出来的零，比一句失败提示更误导。只有快照确实带 month 才认为有数据。
    unavailable: isCurrent && !item.snapshot?.month && !item.snapshot?.platformExpired,
  };
};

const monthTitleOf = (state) => {
  if (state.isCurrent) return t("commonApp.subscription.monthlyTitle");
  // 标题说「每日消耗」、页脚说「合计」：两处都用 monthTotal 会在同一张卡上重复两遍同一个句子
  return t("commonApp.subscription.monthTitle", { year: state.year, month: state.month });
};

// 柱高按当月最大值归一；今天那根高亮（按北京时间的「今天」）
const currentDayKey = computed(() => {
  const shifted = new Date(clockTick.value + 8 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
});

const daysInMonthOf = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

// 柱状图数据：补齐整月每一天（没花钱的日子留空柱），保证 x 轴等距
const monthBarsOf = (state) => {
  const total = daysInMonthOf(state.year, state.month);
  const map = new Map((state.data?.days || []).map((d) => [d.date, Number(d.cost) || 0]));
  const max = Math.max(0, ...Array.from(map.values()));
  const prefix = `${state.year}-${String(state.month).padStart(2, "0")}`;
  return Array.from({ length: total }, (_, i) => {
    const date = `${prefix}-${String(i + 1).padStart(2, "0")}`;
    const cost = map.get(date) || 0;
    return {
      date,
      day: i + 1,
      cost,
      isToday: date === currentDayKey.value,
      height: max > 0 ? Math.max(cost > 0 ? 4 : 0, Math.round((cost / max) * 100)) : 0,
    };
  });
};

const monthTotalOf = (state) => {
  const direct = Number(state.data?.cost);
  if (Number.isFinite(direct)) return direct;
  return (state.data?.days || []).reduce((sum, d) => sum + (Number(d.cost) || 0), 0);
};

const loadMonth = async (item, year, month) => {
  const key = monthKeyOf(item.id, year, month);
  if (monthLoading.value === key) return;
  const current = currentBeijingMonth();
  if (year > current.year || (year === current.year && month > current.month)) return;
  if (monthCache.value[key] && !monthCache.value[key].error) return;
  monthLoading.value = key;
  try {
    const data = await window.services.fetchSubscriptionMonth({ id: item.id, year, month });
    monthCache.value = { ...monthCache.value, [key]: data || { year, month, cost: 0, days: [] } };
  } catch (e) {
    monthCache.value = { ...monthCache.value, [key]: { error: e.code || "http" } };
    MessagePlugin.error(t(`commonApp.subscription.error.${e.code || "http"}`));
  } finally {
    if (monthLoading.value === key) monthLoading.value = "";
  }
};

const shiftMonth = (item, delta) => {
  const view = monthView.value[item.id] || currentBeijingMonth();
  const base = new Date(Date.UTC(view.year, view.month - 1 + delta, 1));
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth() + 1;
  monthView.value = { ...monthView.value, [item.id]: { year, month } };
  const current = currentBeijingMonth();
  const isFuture = year > current.year || (year === current.year && month > current.month);
  if (!isFuture) loadMonth(item, year, month);
};

// 进入页面时把「本月」快照之外的月份按需补拉一次（只在用户已经翻过月时发生）
watch(
  () => items.value.map((i) => `${i.id}:${i.updatedAt}`).join("|"),
  () => {
    for (const item of items.value) {
      if (!isBalanceItem(item)) continue;
      const view = monthView.value[item.id];
      if (!view) continue;
      const current = currentBeijingMonth();
      if (view.year === current.year && view.month === current.month) continue;
      loadMonth(item, view.year, view.month);
    }
  },
);

// ==================== 重新读取数据的时机 ====================
// 本视图挂在 index.vue 的「已访问标签页」列表里，用 v-if + v-show 保持不销毁：
// onMounted 只跑一次，之后再回到本页不会重建组件。而托盘弹窗每次展开都会重读并刷新快照，
// 只存进 DB 不会通知到这里 —— 不主动重读就会出现「托盘已刷新、页面还是旧值」。
// 因此三处都要重读：① 页签变可见；② 窗口重新获得焦点 / 重新可见（从菜单栏弹窗点回主窗口、
// 或 Tauri 把隐藏的主窗口 show 出来）；③ 重新进入插件（uTools 版页面重建，走 onMounted）。
// 可见 / 聚焦只读库（便宜、不联网）——数据已经是共享的那份，重读就能看到托盘刷新的结果；
// 只有首次挂载才按 5 分钟节流打一次接口。
const ACTIVE_TAB = "subscription";
const { activeApp } = useAppContext();
const isVisible = computed(() => activeApp.value === "common" && props.activeTab === ACTIVE_TAB);

const reloadFromStore = () => {
  loadConsent();
  loadSubscriptions();
};
const reloadWithRefresh = (force = false) => {
  loadConsent();
  loadSubscriptions();
  if (consentEnabled.value && items.value.length) refreshAll(force);
};

// 页签变可见：先读库，再按服务层的 5 分钟节流打一次接口（与进页面同一套动作）。
// 切回本页时自动刷新，并让右上角刷新按钮保持加载态。
const { autoRefreshing, refreshNow } = usePageRefresh("common", "subscription", () => {
  if (consentEnabled.value) reloadWithRefresh(false);
});

const handlePageVisible = () => {
  loadConsent();
  if (consentEnabled.value) reloadFromStore();
  else if (!consentAnswered.value) openConsent();
};

// 窗口重新聚焦 / 重新可见：桌面版主窗口被托盘「打开主窗口」show 出来时 WebView 不重建，
// watch 不会触发，只能靠这两个事件补。
const onWindowWake = () => {
  if (isVisible.value) handlePageVisible();
};

onMounted(() => {
  loadConsent();
  try {
    providers.value = window.services.getSubscriptionProviders() || [];
  } catch (e) {
    providers.value = [{ id: "open-design", label: "Open Design" }];
  }
  if (!consentAnswered.value) openConsent();
  else if (consentEnabled.value) refreshNow();
  // 峰谷倒计时每秒走一格（纯本地计算）；到点后重读列表拿 preload 重算的 peak。
  // 10 秒足够读清「x 小时后切换」，但它同时驱动月柱状图的「今天」高亮，所以用 1 秒更跟手。
  clockTimer = window.setInterval(() => {
    clockTick.value = Date.now();
    checkPeakFlip();
  }, 1000);
  window.addEventListener("focus", onWindowWake);
  document.addEventListener("visibilitychange", onWindowWake);
  window.addEventListener("ccconfig:subscription-consent-changed", onConsentChanged);
});

onUnmounted(() => {
  if (clockTimer) window.clearInterval(clockTimer);
  clockTimer = null;
  window.removeEventListener("focus", onWindowWake);
  document.removeEventListener("visibilitychange", onWindowWake);
  window.removeEventListener("ccconfig:subscription-consent-changed", onConsentChanged);
});
</script>

<template>
  <div class="subs-container">
    <div class="subs-header">
      <span class="subs-tip">{{ t('commonApp.subscription.tip') }}</span>
      <Space size="small">
        <Button size="small" variant="text" @click="openPrivacy">
          {{ t('commonApp.subscription.privacyOpen') }}
        </Button>
        <Button size="small" theme="primary" @click="openAdd">
          <template #icon><AddIcon /></template> {{ t('commonApp.subscription.add') }}
        </Button>
        <Tooltip :content="t('common.refresh')" placement="top">
          <Button size="small" variant="outline" :loading="refreshingAll || autoRefreshing" @click="refreshAll(true)">
            <template #icon><RefreshIcon /></template>
          </Button>
        </Tooltip>
      </Space>
    </div>

    <div v-if="!consentEnabled" class="subs-consent-banner">
      <span>{{ t('commonApp.subscription.privacyDisabledTip') }}</span>
      <Button size="small" theme="primary" @click="openConsent">
        {{ t('commonApp.subscription.privacyEnable') }}
      </Button>
    </div>

    <div v-if="!items.length" class="subs-empty">
      <Empty :description="t('commonApp.subscription.empty')">
        <template #action>
          <Button size="small" theme="primary" @click="openAdd">
            <template #icon><AddIcon /></template> {{ t('commonApp.subscription.add') }}
          </Button>
        </template>
      </Empty>
    </div>

    <div v-else class="subs-list">
      <div v-for="item in items" :key="item.id" class="subs-card">
        <!-- 卡片头：备注名与操作按钮同一行，标签单独一行（标签多了也不会把按钮挤走） -->
        <div class="subs-card-head">
          <span class="subs-name" :title="item.label || item.providerLabel">{{ item.label || item.providerLabel }}</span>
          <Space size="small" class="subs-card-actions">
            <Tooltip :content="t('common.refresh')" placement="top">
              <Button
                size="small"
                variant="text"
                theme="default"
                :loading="busyId === item.id"
                @click="refreshOne(item)"
              >
                <template #icon><RefreshIcon /></template>
              </Button>
            </Tooltip>
            <Tooltip :content="reloginLabelOf(item)" placement="top">
              <Button size="small" variant="text" theme="default" @click="relogin(item)">
                <template #icon><LoginIcon /></template>
              </Button>
            </Tooltip>
            <Tooltip :content="t('common.edit')" placement="top">
              <Button size="small" variant="text" theme="default" @click="openEdit(item)">
                <template #icon><EditIcon /></template>
              </Button>
            </Tooltip>
            <Popconfirm
              theme="danger"
              :content="t('commonApp.subscription.deleteConfirm')"
              @confirm="removeItem(item)"
            >
              <Tooltip :content="t('common.delete')" placement="top">
                <Button size="small" variant="text" theme="danger">
                  <template #icon><DeleteIcon /></template>
                </Button>
              </Tooltip>
            </Popconfirm>
          </Space>
        </div>

        <div v-if="hasCardTags(item)" class="subs-card-tags">
          <Tag v-if="item.label !== item.providerLabel" size="small" variant="light" theme="primary">{{ item.providerLabel }}</Tag>
          <Tooltip v-if="item.commonProvider" :content="t('commonApp.subscription.commonLinkedHint')" placement="top">
            <Tag size="small" variant="light" theme="success">
              {{ t('commonApp.subscription.commonLinked', { name: item.commonProvider }) }}
            </Tag>
          </Tooltip>
          <Tag v-if="item.snapshot?.plan" size="small" variant="light">{{ item.snapshot.plan }}</Tag>
          <Tag v-if="item.cookieExpired" size="small" variant="light" theme="danger">
            {{ expiredTagOf(item) }}
          </Tag>
        </div>

        <div v-if="item.snapshot" class="subs-meta">
          <span v-if="item.snapshot.account?.email">{{ item.snapshot.account.email }}</span>
          <span v-if="item.snapshot.periodEnd">
            {{ t('commonApp.subscription.period', { start: dateText(item.snapshot.periodStart), end: dateText(item.snapshot.periodEnd) }) }}
          </span>
          <span v-if="item.snapshot.cancelAtPeriodEnd" class="subs-warn">
            {{ t('commonApp.subscription.cancelAtPeriodEnd') }}
          </span>
        </div>

        <!-- 余额型（DeepSeek）：余额 / 今日消耗 / 峰谷时段 + 月度柱状图 -->
        <template v-if="isBalanceItem(item)">
          <div class="subs-stats">
            <div class="subs-stat">
              <span class="subs-stat-label">{{ t('commonApp.subscription.billingBalance') }}</span>
              <span
                class="subs-stat-value"
                :class="{ 'is-negative': isNegativeMoney(item.snapshot.balance?.total) }"
              >{{ moneyText(item.snapshot.balance?.total, item.snapshot.balance?.currency) }}</span>
            </div>
            <div class="subs-stat">
              <span class="subs-stat-label">{{ t('commonApp.subscription.billingToday') }}</span>
              <span v-if="item.snapshot.today" class="subs-stat-value">
                {{ moneyText(item.snapshot.today.cost, item.snapshot.balance?.currency) }}
              </span>
              <span v-else class="subs-stat-value is-muted">—</span>
            </div>
            <div class="subs-stat">
              <span class="subs-stat-label">{{ t('commonApp.subscription.billingPeakPeriod') }}</span>
              <span
                v-if="item.snapshot.peak"
                class="subs-stat-value"
                :class="item.snapshot.peak.isPeak ? 'is-peak' : 'is-offpeak'"
              >
                {{ item.snapshot.peak.isPeak
                  ? t('commonApp.subscription.peak')
                  : t('commonApp.subscription.offPeak') }}
              </span>
              <span v-else class="subs-stat-value is-muted">—</span>
              <span v-if="item.snapshot.peak" class="subs-stat-foot">
                {{ peakCountdownText(item.snapshot.peak) }}
              </span>
            </div>
          </div>

          <div v-if="item.snapshot.peakWarningYear" class="subs-warn-block">
            {{ t('commonApp.subscription.peakScheduleWarning', { year: item.snapshot.peakWarningYear }) }}
          </div>

          <button
            v-if="item.snapshot.platformExpired"
            type="button"
            class="subs-warn-block is-clickable"
            @click="openPlatformEdit(item)"
          >
            {{ t('commonApp.subscription.platformExpiredWarn') }}
          </button>
          <div v-else-if="item.snapshot.platformError === 'platform_blocked'" class="subs-warn-block">
            {{ t('commonApp.subscription.platformBlockedWarn') }}
          </div>

          <!-- 没有平台登录态：今日与月度区给出引导，不显示假数字 -->
          <div v-if="!item.hasPlatformToken && !item.snapshot.platformExpired" class="subs-platform-guide">
            <div class="subs-platform-guide-title">{{ t('commonApp.subscription.platformMissing') }}</div>
            <div class="subs-platform-guide-hint">{{ t('commonApp.subscription.platformMissingHint') }}</div>
            <Button size="small" theme="primary" variant="outline" @click="openPlatformEdit(item)">
              {{ t('commonApp.subscription.platformFill') }}
            </Button>
          </div>

          <!-- 登录态过期时不画月度区：那一块只会是 0，等于假数据 -->
          <div v-else-if="!item.snapshot.platformExpired" class="subs-month" :class="{ 'is-loading': monthStateOf(item).loading }">
            <div class="subs-month-head">
              <span class="subs-month-title">{{ monthTitleOf(monthStateOf(item)) }}</span>
              <span class="subs-month-nav">
                <Button size="small" variant="text" :title="t('commonApp.subscription.monthPrev')" @click="shiftMonth(item, -1)">
                  ‹
                </Button>
                <Button
                  size="small"
                  variant="text"
                  :title="t('commonApp.subscription.monthNext')"
                  :disabled="monthStateOf(item).isCurrent"
                  @click="shiftMonth(item, 1)"
                >
                  ›
                </Button>
              </span>
            </div>
            <div v-if="monthStateOf(item).future" class="subs-month-empty">
              {{ t('commonApp.subscription.monthlyFuture') }}
            </div>
            <div v-else-if="monthStateOf(item).loading" class="subs-month-empty">
              <Loading size="14px" />
              <span>{{ t('commonApp.subscription.monthlyLoading', { year: monthStateOf(item).year, month: monthStateOf(item).month }) }}</span>
            </div>
            <div v-else-if="monthStateOf(item).unavailable" class="subs-month-empty is-error">
              {{ t('commonApp.subscription.monthlyUnavailable') }}
            </div>
            <div v-else-if="monthStateOf(item).error" class="subs-month-empty is-error">
              {{ t(`commonApp.subscription.error.${monthStateOf(item).error}`) }}
            </div>
            <template v-else>
              <div class="subs-bars" role="img" :aria-label="monthTitleOf(monthStateOf(item))">
                <span
                  v-for="bar in monthBarsOf(monthStateOf(item))"
                  :key="bar.date"
                  class="subs-bar-col"
                  :class="{ 'is-today': bar.isToday }"
                  :title="`${bar.date} ${moneyText(bar.cost, item.snapshot.balance?.currency)}`"
                >
                  <span class="subs-bar-fill" :style="{ height: `${bar.height}%` }" />
                </span>
              </div>
              <div class="subs-month-foot">
                <span>{{ monthStateOf(item).isCurrent
                  ? t('commonApp.subscription.monthlyTotal')
                  : t('commonApp.subscription.monthTotal', { year: monthStateOf(item).year, month: monthStateOf(item).month }) }}</span>
                <span class="subs-month-sum">{{ moneyText(monthTotalOf(monthStateOf(item)), item.snapshot.balance?.currency) }}</span>
              </div>
              <div v-if="!monthStateOf(item).data?.days?.length" class="subs-month-empty">
                {{ t('commonApp.subscription.monthlyNoData') }}
              </div>
            </template>
          </div>
        </template>

        <div v-else-if="item.snapshot?.windows?.length" class="subs-windows">
          <div v-for="w in item.snapshot.windows" :key="w.key" class="subs-window">
            <div class="subs-window-head">
              <span class="subs-window-name">{{ windowName(w.key) }}</span>
              <span class="subs-window-pct" :class="`is-${barTheme(remainingOf(w))}`">{{ t('commonApp.subscription.remainingShort', { percent: remainingOf(w) }) }}</span>
            </div>
            <div class="subs-bar">
              <div
                class="subs-bar-inner"
                :class="`is-${barTheme(remainingOf(w))}`"
                :style="{ width: `${remainingOf(w)}%` }"
              />
            </div>
            <div class="subs-window-foot">
              <span v-if="hasCreditValues(w)">{{ creditsText(w.usedCredits) }} / {{ creditsText(w.limitCredits) }} {{ t('commonApp.subscription.creditsUnit') }}</span>
              <span v-else></span>
              <span v-if="w.resetsAt">{{ resetText(w.resetsAt) }}</span>
            </div>
          </div>
        </div>

        <div v-else class="subs-nodata">{{ t('commonApp.subscription.noSnapshot') }}</div>

        <div v-if="item.lastError" class="subs-error">
          {{ errorTextOf(item) }}
          <span v-if="item.cookieExpired" class="subs-error-hint">{{ expiredHintOf(item) }}</span>
        </div>
      </div>
    </div>

    <!-- 添加 / 编辑 -->
    <Dialog
      v-model:visible="dialogVisible"
      :header="editTarget ? t('commonApp.subscription.editTitle') : t('commonApp.subscription.addTitle')"
      width="520px"
      :confirm-btn="{ content: t('common.save'), loading: saving, disabled: !editTarget && !canSave }"
      :cancel-btn="{ content: t('common.cancel') }"
      @confirm="submit"
    >
      <div class="subs-form">
        <div class="subs-form-item">
          <label class="subs-form-label">{{ t('commonApp.subscription.provider') }}</label>
          <Select
            v-model="form.provider"
            :options="providerOptions"
            :disabled="!!editTarget"
            :style="{ width: '100%' }"
            @change="onProviderChange"
          />
        </div>

        <div class="subs-form-item">
          <label class="subs-form-label">{{ t('commonApp.subscription.label') }}</label>
          <Input
            v-model="form.label"
            :placeholder="isApiKeyProvider ? t('commonApp.subscription.labelPlaceholderApiKey') : (editTarget?.snapshot?.account?.email || t('commonApp.subscription.labelPlaceholder'))"
          />
        </div>

        <div v-if="isApiKeyProvider" class="subs-form-item">
          <label class="subs-form-label">{{ t('commonApp.subscription.apiKey') }}</label>
          <div class="subs-login-box">
            <div v-if="editFromCommon && !effectiveApiKey" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ t('commonApp.subscription.apiKeyFromCommon', { name: editFromCommon }) }}</span>
            </div>
            <div v-else-if="captureState === 'stored'" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ t('commonApp.subscription.apiKeyStored') }}</span>
            </div>
            <div v-else-if="captureState === 'manual'" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ t('commonApp.subscription.apiKeyFilled') }}</span>
            </div>
            <div v-else class="subs-login-line is-miss">
              <LinkIcon />
              <span>{{ t('commonApp.subscription.apiKeyMissing') }}</span>
            </div>
            <Input
              v-model="form.apiKey"
              type="password"
              autocomplete="off"
              :placeholder="t('commonApp.subscription.apiKeyPlaceholder')"
            />
            <div class="subs-login-actions">
              <Button size="small" variant="outline" @click="openLogin">
                <template #icon><LinkIcon /></template> {{ t('commonApp.subscription.openKeyPage') }}
              </Button>
            </div>
            <div class="subs-login-hint">
              {{ editFromCommon ? t('commonApp.subscription.apiKeyTakeOver') : t('commonApp.subscription.apiKeyHint') }}
            </div>
          </div>
        </div>

        <!-- 平台登录态（可选）：DeepSeek 的今日/月度用量只认网页登录态，与 API Key 分开存 -->
        <div v-if="isApiKeyProvider && hasPlatformTokenField" class="subs-form-item">
          <label class="subs-form-label">{{ t('commonApp.subscription.platformToken') }}</label>
          <div class="subs-login-box">
            <div v-if="editTarget?.hasPlatformToken && !effectivePlatformToken" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ t('commonApp.subscription.platformTokenStored') }}</span>
            </div>
            <div v-else-if="effectivePlatformToken" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ t('commonApp.subscription.platformTokenFilled') }}</span>
            </div>
            <div v-else class="subs-login-line is-miss">
              <LinkIcon />
              <span>{{ t('commonApp.subscription.platformTokenMissing') }}</span>
            </div>
            <Input
              v-model="form.platformToken"
              type="password"
              autocomplete="off"
              :placeholder="t('commonApp.subscription.platformTokenPlaceholder')"
            />
            <div class="subs-login-actions">
              <Button size="small" variant="outline" @click="openLogin">
                <template #icon><LinkIcon /></template> {{ t('commonApp.subscription.platformTokenHowto') }}
              </Button>
            </div>
            <div class="subs-login-hint">{{ t('commonApp.subscription.platformTokenHint') }}</div>
          </div>
        </div>

        <!-- 不能写成 v-else：平台登录态块插在 API Key 块与它之间，v-else 会配到新块上，
             API Key 型（OpenCode Go / Command Code）编辑时就会同时冒出浏览器 Cookie 登录态。 -->
        <div v-if="!isApiKeyProvider" class="subs-form-item">
          <label class="subs-form-label">{{ t('commonApp.subscription.loginState') }}</label>
          <div class="subs-login-box">
            <div v-if="captureState === 'reading'" class="subs-login-line">
              <Loading size="14px" />
              <span>{{ t('commonApp.subscription.cookieReading') }}</span>
            </div>
            <div v-else-if="captureState === 'stored'" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ t('commonApp.subscription.cookieStored') }}</span>
            </div>
            <div v-else-if="captureState === 'found'" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ capturedBrowser
                ? t('commonApp.subscription.cookieFoundIn', { browser: capturedBrowser })
                : t('commonApp.subscription.cookieFound') }}</span>
            </div>
            <div v-else-if="captureState === 'manual'" class="subs-login-line is-ok">
              <CheckCircleFilledIcon />
              <span>{{ t('commonApp.subscription.cookieManual') }}</span>
            </div>
            <div v-else class="subs-login-line is-miss">
              <LinkIcon />
              <span>{{ t('commonApp.subscription.cookieNotFound') }}</span>
            </div>
            <div v-if="captureState === 'notfound' && captureReason" class="subs-login-reason">
              {{ t(`commonApp.subscription.${captureReason}Hint`) }}
            </div>
            <div class="subs-login-actions">
              <Button size="small" variant="outline" @click="readCookie">
                {{ t('commonApp.subscription.readCookie') }}
              </Button>
              <Button size="small" variant="outline" @click="openLogin">
                <template #icon><LoginIcon /></template> {{ t('commonApp.subscription.openLogin') }}
              </Button>
              <Button size="small" variant="outline" @click="pickDir">
                <template #icon><FolderAddIcon /></template> {{ t('commonApp.subscription.dirButton') }}
              </Button>
            </div>
            <div class="subs-dirs">
              <div class="subs-dirs-head">
                <span>{{ t('commonApp.subscription.dirTitle') }}</span>
                <span class="subs-dirs-hint">{{ formDirs.length ? '' : t('commonApp.subscription.dirEmpty') }}</span>
              </div>
              <div v-for="dir in formDirs" :key="dir" class="subs-dir-row">
                <Tooltip :content="dir" placement="top-left">
                  <span class="subs-dir-path">{{ dir }}</span>
                </Tooltip>
                <Button
                  size="small"
                  variant="text"
                  :title="t('commonApp.subscription.dirRemove')"
                  @click="removeDir(dir)"
                >
                  <template #icon><CloseIcon /></template>
                </Button>
              </div>
              <div class="subs-dirs-hint is-block">{{ t('commonApp.subscription.dirHint') }}</div>
            </div>
            <div class="subs-login-hint">{{ t('commonApp.subscription.loginHint') }}</div>
            <div class="subs-manual">
              <div class="subs-dirs-head">
                <span>{{ t('commonApp.subscription.manualTitle') }}</span>
                <Button size="small" variant="text" theme="primary" class="subs-manual-btn" @click="openLogin">
                  <template #icon><LinkIcon /></template>
                  {{ t('commonApp.subscription.manualHowto') }}
                </Button>
              </div>
              <Input
                v-model="manualCookie"
                type="textarea"
                :autosize="{ minRows: 2, maxRows: 4 }"
                :placeholder="t('commonApp.subscription.manualPlaceholder')"
              />
              <div class="subs-dirs-hint is-block">{{ t('commonApp.subscription.manualHint') }}</div>
            </div>
          </div>
        </div>
      </div>
    </Dialog>

    <!-- 首次使用 / 隐私说明 -->
    <Dialog
      v-model:visible="showPrivacy"
      :header="t('commonApp.subscription.privacyTitle')"
      width="560px"
      :footer="false"
    >
      <div class="subs-privacy">
        <p>{{ t('commonApp.subscription.privacyIntro') }}</p>
        <p>{{ t('commonApp.subscription.privacyScope') }}</p>
        <p>{{ t('commonApp.subscription.privacyDestination') }}</p>
        <p>{{ t('commonApp.subscription.privacyDisable') }}</p>
        <div class="subs-privacy-actions">
          <Button v-if="!privacyReadonly" variant="outline" @click="declineConsent">
            {{ t('commonApp.subscription.privacyLater') }}
          </Button>
          <Button theme="primary" @click="acceptConsent">
            {{ privacyReadonly ? t('common.ok') : t('commonApp.subscription.privacyAccept') }}
          </Button>
        </div>
      </div>
    </Dialog>
  </div>
</template>
