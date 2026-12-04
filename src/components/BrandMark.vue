<script setup>
import { computed } from "vue";

// 品牌图标：models.dev 的单色 SVG（生成期已过滤脚本 / 位图 / 硬编码颜色）。
// 透明底、只画图形；渲染尺寸由 size 决定，颜色跟随当前文字色。
const props = defineProps({
  // { name, mark: { viewBox, body } | null } ；为空时整块不渲染
  brand: { type: Object, default: null },
  // 悬停提示用的名字（默认取 brand.name）
  name: { type: String, default: "" },
  size: { type: Number, default: 18 },
  // 没有品牌图标时是否退回首字母。列表默认不画，避免整列都是字母块。
  fallback: { type: Boolean, default: false },
});

const label = computed(() => String(props.name || props.brand?.name || "").trim());
const initial = computed(() => {
  const text = label.value.replace(/[^\p{L}\p{N}]/gu, "");
  return text ? text[0].toUpperCase() : "?";
});
const mark = computed(() => props.brand?.mark || null);
const visible = computed(() => !!mark.value || (props.fallback && !!label.value));
const style = computed(() => ({
  height: `${props.size}px`,
  maxWidth: `${Math.round(props.size * 2.6)}px`,
  fontSize: `${Math.max(9, Math.round(props.size * 0.7))}px`,
}));
</script>

<template>
  <span
    v-if="visible"
    class="brand-mark"
    :style="style"
    :title="label || undefined"
    :aria-label="label || undefined"
    role="img"
  >
    <svg
      v-if="mark"
      class="brand-mark-svg"
      :viewBox="mark.viewBox || '0 0 24 24'"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      v-html="mark.body"
    />
    <span v-else class="brand-mark-initial" aria-hidden="true">{{ initial }}</span>
  </span>
</template>

<style scoped>
.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  color: var(--td-text-color-primary);
  line-height: 1;
  user-select: none;
}
/* 图标按自身比例缩放：方形标与长条 wordmark 都不变形，也不撑高行。 */
.brand-mark-svg {
  height: 100%;
  width: auto;
  max-width: 100%;
  display: block;
}
.brand-mark-initial {
  font-weight: 600;
  color: var(--td-text-color-secondary);
  text-transform: uppercase;
}
</style>
