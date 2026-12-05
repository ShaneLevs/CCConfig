<script setup>
// Hermes 模型配置页：~/.hermes/config.yaml
// 管理自定义供应商（custom_providers 列表）CRUD + 内嵌模型编辑（models 字典：ID + 上下文长度），
// 星标 = 设为默认模型（顶层 model.provider / model.default）。
// Hermes v12+ 顶层 providers 字典（Web UI 托管）只读展示：可设默认，禁改禁删。
// 风格与 ZCode 配置页一致：供应商手风琴 + 模型标签；模型在供应商弹窗内编辑（Hermes 数据模型如此）。
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import {
  Empty, Button, Tag, Dialog, Input, InputNumber, MessagePlugin,
  Select, Popconfirm, Alert as TAlert, Tooltip, Link,
  Collapse, CollapsePanel,
} from "tdesign-vue-next";
import {
  RefreshIcon, EditIcon, AddIcon, DeleteIcon, StarIcon, LockOnIcon,
} from "tdesign-icons-vue-next";
import ApiKeyInput from "../../components/ApiKeyInput.vue";
import GatewayTakeoverTag from "../../components/GatewayTakeoverTag.vue";
import { useFirstProviderExpand } from "../../composables/useFirstProviderExpand";
import { findModelPreset, getPresetValues } from "../../utils/modelPresets";
import { useGatewayTakeover } from "../../composables/useGatewayTakeover";
import { modelBrandFor } from "../../utils/modelBrands";
import BrandMark from "../../components/BrandMark.vue";
import ModelLabel from "../../components/ModelLabel.vue";
import "./styles/ConfigView.css";

const { t } = useI18n();
// 网关下发的 router 条目可能处于「持续接管」状态：标签只渲染在 router 上
const { refresh: refreshTakeover, isRouterEntry } = useGatewayTakeover("hermes");
const hermesPresetContext = new WeakMap();

// Hermes 模型行只有模型 ID + 上下文长度：失焦时按预设补齐上下文。
const fillHermesModel = (row) => {
  if (!row) return;
  const result = findModelPreset(row.modelId);
  // 歧义结果只有 candidates、没有 preset
  if (!result || result.ambiguous) {
    const last = hermesPresetContext.get(row);
    if (last && Number(row.contextLength) === last) row.contextLength = null;
    hermesPresetContext.delete(row);
    return;
  }
  const values = getPresetValues(result.preset, result.contextWindowOverride);
  const last = hermesPresetContext.get(row);
  const current = Number(row.contextLength) || 0;
  if (!current || current === last) row.contextLength = values.contextWindow || null;
  hermesPresetContext.set(row, values.contextWindow);
};

// API 模式与服务层 HERMES_API_MODES 一致（chat_completions / anthropic_messages / codex_responses / bedrock_converse）
const apiModeOptions = [
  { labelKey: "hermes.config.apiMode.chatCompletions", value: "chat_completions" },
  { labelKey: "hermes.config.apiMode.anthropicMessages", value: "anthropic_messages" },
  { labelKey: "hermes.config.apiMode.codexResponses", value: "codex_responses" },
  { labelKey: "hermes.config.apiMode.bedrockConverse", value: "bedrock_converse" },
];
const apiModeSelectOptions = computed(() =>
  apiModeOptions.map((o) => ({ label: t(o.labelKey), value: o.value }))
);

const loading = ref(false);
const warningMsg = ref("");
const providers = ref([]);
const expandedList = ref([]);
useFirstProviderExpand(providers, expandedList, (p) => p.name);

const defaultKey = ref(null); // { provider, modelId }
const isDefaultModel = (p, m) =>
  !!defaultKey.value &&
  defaultKey.value.provider === p.name &&
  defaultKey.value.modelId === m.modelId;

const formatNumber = (n) => {
  if (!n) return "";
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
};

// ==================== 数据加载 ====================

const refresh = () => {
  refreshTakeover();
  loading.value = true;
  warningMsg.value = "";
  try {
    providers.value = window.services.getHermesProviderList() || [];
    defaultKey.value = window.services.getHermesDefaultModel() || null;
  } catch (e) {
    console.error("加载 Hermes 配置失败:", e);
    warningMsg.value = e.message || t("common.loadFailed");
  } finally {
    loading.value = false;
  }
};

const openConfigFile = () => {
  try { window.services.openHermesConfigFile(); } catch { /* ignore */ }
};

// ==================== 供应商弹窗（模型内嵌编辑） ====================

const emptyForm = () => ({
  name: "", apiMode: "chat_completions", baseUrl: "", apiKey: "",
  rateLimitDelay: null, models: [],
});
const addDialog = ref(false);
const addForm = ref(emptyForm());
const editDialog = ref(false);
const editingProvider = ref("");
const editForm = ref(emptyForm());
// 编辑弹窗初始加载的 key，保存时判断是否被用户改动/清空
const originalApiKey = ref("");

const addModelRow = (form) => {
  form.models.push({ modelId: "", contextLength: null, _raw: {} });
};

const removeModelRow = (form, idx) => {
  form.models.splice(idx, 1);
};

const openAddDialog = () => {
  addForm.value = emptyForm();
  addDialog.value = true;
};

const handleAddProvider = () => {
  const name = addForm.value.name.trim();
  if (!name) { MessagePlugin.warning(t("hermes.provider.nameRequired")); return; }
  try {
    window.services.addHermesProvider({
      name,
      apiMode: addForm.value.apiMode,
      baseUrl: addForm.value.baseUrl.trim(),
      apiKey: addForm.value.apiKey.trim(),
      rateLimitDelay: Number(addForm.value.rateLimitDelay) || 0,
      models: addForm.value.models,
    });
    MessagePlugin.success(t("hermes.provider.added"));
    addDialog.value = false;
    refresh();
  } catch (e) {
    MessagePlugin.error(t("hermes.provider.addFailed", { message: e.message }));
  }
};

const handleEdit = (provider) => {
  editingProvider.value = provider.name;
  editForm.value = {
    name: provider.name || "",
    apiMode: provider.apiMode || "chat_completions",
    baseUrl: provider.baseUrl || "",
    apiKey: provider.apiKey || "",
    rateLimitDelay: provider.rateLimitDelay || null,
    models: (provider.models || []).map((m) => ({ ...m })),
  };
  originalApiKey.value = provider.apiKey || "";
  editDialog.value = true;
};

const handleSaveProvider = () => {
  try {
    const payload = {
      apiMode: editForm.value.apiMode,
      baseUrl: editForm.value.baseUrl.trim(),
      rateLimitDelay: Number(editForm.value.rateLimitDelay) || 0,
      models: editForm.value.models,
    };
    // key：清空 → 删除；改动 → 覆盖；未动 → 不回传
    if (!editForm.value.apiKey && originalApiKey.value) payload.clearApiKey = true;
    else if (editForm.value.apiKey !== originalApiKey.value) payload.apiKey = editForm.value.apiKey.trim();
    window.services.updateHermesProvider(editingProvider.value, payload);
    MessagePlugin.success(t("hermes.provider.updated"));
    editDialog.value = false;
    refresh();
  } catch (e) {
    MessagePlugin.error(t("hermes.provider.saveFailed", { message: e.message }));
  }
};

const handleDeleteProvider = (provider) => {
  try {
    window.services.deleteHermesProvider(provider.name);
    MessagePlugin.success(t("hermes.provider.deleted", { name: provider.name }));
    refresh();
  } catch (e) {
    MessagePlugin.error(t("hermes.provider.deleteFailed", { message: e.message }));
  }
};

// ==================== 默认模型 ====================

// 星标 → 顶层 model.provider 指向该供应商 + model.default 指向该模型
// （即 cc-switch 对 Hermes 的「切换」语义；Hermes 托管供应商也可设默认）
const setDefaultModel = (p, m) => {
  try {
    window.services.setHermesDefaultModel(p.name, m.modelId);
    MessagePlugin.success(t("hermes.model.defaultSet", { model: m.modelId }));
    refresh();
  } catch (e) {
    MessagePlugin.error(t("hermes.model.saveFailed", { message: e.message }));
  }
};

onMounted(refresh);
</script>

<template>
  <div class="hermes-config-container">
    <!-- 顶部工具栏：路径提示 + 操作 -->
    <div class="hermes-toolbar">
      <div class="hermes-toolbar-left">
        <span class="hermes-toolbar-tip">
          <Link theme="primary" :underline="true" @click="openConfigFile">~/.hermes/config.yaml</Link>
          <span class="hermes-toolbar-sub">{{ t("hermes.config.toolbarSubtitle") }}</span>
        </span>
      </div>
      <div class="hermes-toolbar-right">
        <Button size="small" variant="outline" theme="primary" @click="openAddDialog">
          <template #icon><AddIcon /></template> {{ t("hermes.config.addProvider") }}
        </Button>
        <Tooltip :content="t('common.refresh')" placement="top">
          <Button size="small" variant="outline" :loading="loading" @click="refresh">
            <template #icon><RefreshIcon /></template>
          </Button>
        </Tooltip>
      </div>
    </div>

    <div v-if="warningMsg" class="hermes-config-warning">
      <TAlert :message="warningMsg" theme="warning" show-icon />
    </div>

    <template v-if="!loading">
      <div v-if="providers.length === 0" class="hermes-config-empty">
        <Empty :description="t('hermes.config.emptyProviders')" />
      </div>

      <div v-else class="hermes-provider-list">
        <Collapse v-model="expandedList" class="hermes-provider-collapse">
          <CollapsePanel v-for="p in providers" :key="p.name" :value="p.name">
              <template #header>
                <div class="hermes-provider-header-left">
                  <span class="hermes-provider-name">{{ p.name }}</span>
                  <GatewayTakeoverTag v-if="isRouterEntry(p.name)" :app="'hermes'" />
                  <Tag size="small" variant="outline">{{ p.apiMode }}</Tag>
                  <Tooltip v-if="p.readonly" :content="t('hermes.config.readonlyTooltip')" placement="top">
                    <Tag size="small" theme="default" variant="light"><LockOnIcon size="11px" style="vertical-align: -1px" /> {{ t("hermes.config.managedTag") }}</Tag>
                  </Tooltip>
                  <Tag v-if="defaultKey && defaultKey.provider === p.name" size="small" theme="warning" variant="light">{{ t("hermes.config.defaultProvider") }}</Tag>
                  <span class="hermes-model-count">{{ t("hermes.config.modelCount", { count: p.models.length }) }}</span>
                </div>
              </template>
              <template #headerRightContent>
                <div class="hermes-provider-header-right" @click.stop>
                  <Tooltip v-if="p.readonly" :content="t('hermes.config.readonlyEditTooltip')" placement="top">
                    <Button size="small" theme="default" variant="text" disabled>
                      <template #icon><EditIcon /></template> {{ t("common.edit") }}
                    </Button>
                  </Tooltip>
                  <Button v-else size="small" theme="default" variant="text" @click="handleEdit(p)">
                    <template #icon><EditIcon /></template> {{ t("common.edit") }}
                  </Button>
                  <Tooltip v-if="p.readonly" :content="t('hermes.config.readonlyDeleteTooltip')" placement="top">
                    <Button size="small" theme="danger" variant="text" disabled>
                      <template #icon><DeleteIcon /></template>
                    </Button>
                  </Tooltip>
                  <Popconfirm
                    v-else
                    :content="t('hermes.config.deleteProviderConfirm')"
                    theme="danger"
                    @confirm="handleDeleteProvider(p)"
                  >
                    <Button size="small" theme="danger" variant="text">
                      <template #icon><DeleteIcon /></template>
                    </Button>
                  </Popconfirm>
                </div>
              </template>

              <!-- 展开内容：详情 + 模型列表 -->
              <template #content>
                <div class="hermes-provider-body">
                  <div class="hermes-provider-details">
                    <div class="hermes-detail-item">
                      <span class="hermes-detail-label">Base URL</span>
                      <span class="hermes-detail-value">{{ p.baseUrl || "—" }}</span>
                    </div>
                    <div class="hermes-detail-item">
                      <span class="hermes-detail-label">API Key</span>
                      <span class="hermes-detail-value mono">{{ p.apiKey ? t("hermes.config.configured") : t("hermes.config.unconfigured") }}</span>
                    </div>
                    <div class="hermes-detail-item">
                      <span class="hermes-detail-label">{{ t("hermes.config.rateLimitLabel") }}</span>
                      <span class="hermes-detail-value">{{ p.rateLimitDelay ? t("hermes.config.seconds", { count: p.rateLimitDelay }) : "—" }}</span>
                    </div>
                  </div>

                  <div class="hermes-models-section">
                    <div class="hermes-models-title">
                      <span>{{ t("hermes.config.modelsTitle") }}</span>
                    </div>
                    <div v-if="p.models.length === 0" class="hermes-models-empty">
                      {{ p.readonly ? t("hermes.config.modelsEmpty") : t("hermes.config.modelsEmptyEditable") }}
                    </div>
                    <div class="hermes-model-tags">
                      <span v-for="m in p.models" :key="m.modelId" class="hermes-model-tag">
                        <BrandMark :brand="modelBrandFor(m.modelId, p)" :name="m.modelId" :size="12" class="hermes-model-mark" />
                        <ModelLabel :model="m" id-field="modelId" preset-fallback variant="tag" />
                        <span v-if="m.contextLength" class="hermes-model-tag-sub">{{ formatNumber(m.contextLength) }}</span>
                        <Tag v-if="isDefaultModel(p, m)" size="small" theme="success" variant="light">{{ t("common.default") }}</Tag>
                        <Tooltip :content="t('hermes.config.setDefaultTooltip')" placement="top">
                          <span class="hermes-model-tag-star" @click="setDefaultModel(p, m)"><StarIcon size="12px" /></span>
                        </Tooltip>
                      </span>
                    </div>
                  </div>
                </div>
              </template>
            </CollapsePanel>
          </Collapse>
      </div>
    </template>

    <!-- 添加供应商弹窗（模型内嵌编辑） -->
    <Dialog v-model:visible="addDialog" :header="t('hermes.config.addProvider')" width="640px" :confirm-btn="{ content: t('common.add'), theme: 'primary' }" @confirm="handleAddProvider">
      <div class="hermes-edit-form">
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.providerName") }} <span class="hermes-form-required">*</span></label>
          <Input v-model="addForm.name" placeholder="openrouter" />
          <div class="hermes-form-hint">{{ t("hermes.config.nameHint") }}</div>
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.apiModeLabel") }}</label>
          <Select v-model="addForm.apiMode" :options="apiModeSelectOptions" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.baseUrlLabel") }}</label>
          <Input v-model="addForm.baseUrl" placeholder="https://openrouter.ai/api/v1" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.apiKeyLabel") }}</label>
          <ApiKeyInput v-model="addForm.apiKey" :placeholder="t('hermes.config.apiKeyPlaceholder')" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.rateLimitFieldLabel") }}</label>
          <InputNumber v-model="addForm.rateLimitDelay" :min="0" :step="1" placeholder="0" style="width: 220px" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.modelsLabel") }}</label>
          <div class="hermes-model-rows">
            <div v-for="(m, idx) in addForm.models" :key="idx" class="hermes-model-row">
              <Input v-model="m.modelId" :placeholder="t('hermes.config.modelIdPlaceholder')" @blur="fillHermesModel(m)" />
              <InputNumber v-model="m.contextLength" :min="0" :step="1000" :placeholder="t('hermes.config.contextPlaceholder')" class="hermes-model-row-ctx" />
              <span class="hermes-model-row-del" @click="removeModelRow(addForm, idx)"><DeleteIcon size="14px" /></span>
            </div>
            <Button size="small" variant="outline" @click="addModelRow(addForm)">
              <template #icon><AddIcon /></template> {{ t("hermes.config.addModel") }}
            </Button>
          </div>
          <div class="hermes-form-hint">{{ t("hermes.config.modelsHint") }}</div>
        </div>
      </div>
    </Dialog>

    <!-- 编辑供应商弹窗（名称固定；模型内嵌编辑，未知字段自动保留） -->
    <Dialog v-model:visible="editDialog" :header="t('hermes.config.editTitle')" width="640px" :confirm-btn="{ content: t('common.save'), theme: 'primary' }" @confirm="handleSaveProvider">
      <div class="hermes-edit-form">
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.providerName") }}</label>
          <Input :value="editForm.name" disabled />
          <div class="hermes-form-hint">{{ t("hermes.config.nameReadonlyHint") }}</div>
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.apiModeLabel") }}</label>
          <Select v-model="editForm.apiMode" :options="apiModeSelectOptions" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.baseUrlLabel") }}</label>
          <Input v-model="editForm.baseUrl" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.apiKeyLabel") }}</label>
          <ApiKeyInput v-model="editForm.apiKey" :placeholder="originalApiKey ? t('hermes.config.apiKeySavedPlaceholder') : t('hermes.config.apiKeyEmptyPlaceholder')" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.rateLimitFieldLabel") }}</label>
          <InputNumber v-model="editForm.rateLimitDelay" :min="0" :step="1" placeholder="0" style="width: 220px" />
        </div>
        <div class="hermes-form-item">
          <label>{{ t("hermes.config.modelsLabel") }}</label>
          <div class="hermes-model-rows">
            <div v-for="(m, idx) in editForm.models" :key="idx" class="hermes-model-row">
              <Input v-model="m.modelId" :placeholder="t('hermes.config.modelIdPlaceholderEdit')" @blur="fillHermesModel(m)" />
              <InputNumber v-model="m.contextLength" :min="0" :step="1000" :placeholder="t('hermes.config.contextPlaceholder')" class="hermes-model-row-ctx" />
              <span class="hermes-model-row-del" @click="removeModelRow(editForm, idx)"><DeleteIcon size="14px" /></span>
            </div>
            <Button size="small" variant="outline" @click="addModelRow(editForm)">
              <template #icon><AddIcon /></template> {{ t("hermes.config.addModel") }}
            </Button>
          </div>
          <div class="hermes-form-hint">{{ t("hermes.config.modelsEditHint") }}</div>
        </div>
      </div>
    </Dialog>
  </div>
</template>
