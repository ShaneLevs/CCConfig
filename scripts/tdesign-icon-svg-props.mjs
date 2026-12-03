// 替代 tdesign-icons-vue-next/esm/svg-sprite/props/props.js。
// 仅关闭默认 CDN 图标脚本；显式传入 loadDefaultIcons / url 时行为保持不变。
export default {
  name: {
    type: String,
    default: '',
  },
  size: {
    type: String,
    default: undefined,
  },
  url: {
    type: [String, Array],
    default: undefined,
  },
  loadDefaultIcons: {
    type: Boolean,
    default: false,
  },
  onClick: Function,
}
