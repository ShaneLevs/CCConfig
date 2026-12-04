// 品牌数据入口：与模型预设一样在构建期打进包里，桌面版 / uTools 都离线显示图标。
import brandData from "../data/modelBrands.json";
import { createBrandResolver } from "./brandMatch";
import { findModelPreset } from "./modelPresets";

export const MODEL_BRANDS = brandData;
export const brandResolver = createBrandResolver(brandData);

// 供应商（名称 / Base URL）→ 品牌
export const providerBrand = brandResolver.brandOfProvider;
// 预设对象 → 模型作者品牌
export const modelBrand = brandResolver.brandOfPreset;
// 「添加供应商」候选
export const providerPickerOptions = brandResolver.pickerOptions;

// 模型 ID → 作者品牌。列表会反复查询同一批 ID（每次刷新重建行），这里做一层缓存。
const byModelId = new Map();
export const modelBrandById = (modelId) => {
  const key = String(modelId || "").trim();
  if (!key) return null;
  if (!byModelId.has(key)) {
    const result = findModelPreset(key);
    byModelId.set(key, result && !result.ambiguous ? modelBrand(result.preset) : null);
  }
  return byModelId.get(key);
};
