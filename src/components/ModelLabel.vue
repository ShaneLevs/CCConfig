<script setup>
import { computed } from "vue";
import { modelLabel } from "../utils/modelLabel.js";

// 统一的模型行文案：显示名主、模型 ID 次。所有判定都在 modelLabel 里，模板不再写 name || id。
const props = defineProps({
  model: { type: Object, default: null },
  idField: { type: String, default: "id" },
  nameField: { type: String, default: "name" },
  // 其它同样代表这个模型的字符串（例如 grok 的 model、kimi 的 alias），按传入顺序作次信息
  extraIdFields: { type: Array, default: () => [] },
  // 记录里没有名字时，用本地预设目录反查（仅 exact / alias 命中）
  presetFallback: { type: Boolean, default: false },
  // row = 列表行；tag = 供应商卡片里的模型 chip
  variant: { type: String, default: "row" },
  // 点击次信息（模型 ID）复制，事件交给页面处理剪贴板
  copyable: { type: Boolean, default: false },
  copyTitle: { type: String, default: "" },
});
const emit = defineEmits(["copy"]);

const label = computed(() =>
  modelLabel(props.model, {
    idField: props.idField,
    nameField: props.nameField,
    extraIdFields: props.extraIdFields,
    presetFallback: props.presetFallback,
  }),
);

const idValue = computed(() => String((props.model && props.model[props.idField]) ?? "").trim());

const onCopy = () => {
  if (props.copyable && idValue.value) emit("copy", idValue.value);
};
</script>

<template>
  <span v-if="label.primary" class="model-label" :class="`model-label--${variant}`" :title="label.title">
    <span class="model-label-primary">{{ label.primary }}</span>
    <span
      v-for="item in label.secondary"
      :key="item"
      class="model-label-secondary"
      :class="{ 'model-label-copyable': copyable }"
      :title="copyable && copyTitle ? copyTitle : undefined"
      @click="onCopy"
    >{{ item }}</span>
  </span>
</template>

<style scoped>
.model-label {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  /* 放不下时整段次信息落到第二行，主信息独占第一行整宽 */
  flex-wrap: wrap;
  row-gap: 1px;
  min-width: 0;
  max-width: 100%;
}
/* chip 里换行会让供应商卡片高度乱跳，保持单行 */
.model-label--tag { align-items: center; gap: 4px; flex-wrap: nowrap; }
.model-label-primary {
  /* 主信息不主动收缩：空间不够时由次信息换行/让位 */
  flex: 0 0 auto;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--td-text-color-primary);
}
.model-label--tag .model-label-primary { font-size: 12px; }
.model-label-secondary {
  flex: 0 0 auto;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: 'Courier New', Courier, monospace;
  font-size: 11px;
  /* 换行后第二行不需要继承正文的 22px 行高，否则行高会从 24px 涨到 50px+ */
  line-height: 1.2;
  color: var(--td-text-color-placeholder);
}
/* chip 单行：主信息不动，由次信息让位（可收缩 + 可省略） */
.model-label--tag .model-label-secondary { flex: 0 1 auto; min-width: 0; }
.model-label-copyable { cursor: pointer; }
.model-label-copyable:hover { color: var(--td-brand-color); }
</style>
