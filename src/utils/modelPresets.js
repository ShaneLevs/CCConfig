// 模型预设入口：Vue 侧统一从这里查表，避免各弹窗重复 import JSON。
import presetData from "../data/modelPresets.json" with { type: "json" };
import { createModelPresetMatcher } from "./modelPresetMatch.js";

export const MODEL_PRESETS = presetData.models || [];
export const MODEL_PRESET_LABS = presetData.labs || {};
export const findModelPreset = createModelPresetMatcher(MODEL_PRESETS);
export { getPresetValues, tokenizeModelId, extractContextHint } from "./modelPresetMatch.js";
