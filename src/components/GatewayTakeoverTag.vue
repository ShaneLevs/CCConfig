<script setup>
import { useI18n } from "vue-i18n";
import { Tag, Tooltip } from "tdesign-vue-next";
import { useGatewayTakeover } from "../composables/useGatewayTakeover";

// 网关下发后的「持续接管」标签：只渲染在 router 这条供应商上。
// managed → 「通用网关接管」；state === 'error' → 「同步失败」并把错误原因放进 tooltip。
// 父组件在自己的 refresh() 里调 refresh() 校验指纹（手动编辑会解除并弹出一次提示）。
const props = defineProps({ app: { type: String, required: true } });
const { t } = useI18n();
const { takeover, refresh, isRouterEntry } = useGatewayTakeover(props.app);

defineExpose({ refresh, isRouterEntry });
</script>

<template>
  <Tooltip
    v-if="takeover.managed"
    :content="takeover.state === 'error'
      ? t('common.gatewayTakeoverErrorTooltip', { error: takeover.error || t('common.unknownError') })
      : t('common.gatewayTakeoverTooltip')"
    placement="top"
    overlay-class-name="autoroute-tip-popup"
  >
    <Tag
      size="small"
      :theme="takeover.state === 'error' ? 'danger' : 'primary'"
      variant="light"
      class="gateway-takeover-tag"
    >
      {{ takeover.state === 'error' ? t('common.gatewayTakeoverTagError') : t('common.gatewayTakeoverTag') }}
    </Tag>
  </Tooltip>
</template>
