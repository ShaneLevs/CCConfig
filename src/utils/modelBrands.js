// 品牌数据入口：与模型预设一样在构建期打进包里，桌面版 / uTools 都离线显示图标。
import brandData from "../data/modelBrands.json" with { type: "json" };
import { brandHost, createBrandResolver, normalizeBrandName } from "./brandMatch.js";
import { findModelPreset } from "./modelPresets.js";

export const MODEL_BRANDS = brandData;
export const brandResolver = createBrandResolver(brandData);

// 供应商（名称 / Base URL）→ 品牌
export const providerBrand = brandResolver.brandOfProvider;
// 预设对象 → 模型作者品牌
export const modelBrand = brandResolver.brandOfPreset;
// 「添加供应商」候选
export const providerPickerOptions = brandResolver.pickerOptions;

// 模型行会随每次刷新重建，查询量集中在「同一批 ID + 同一个供应商」上，这里按复合键缓存。
// 上限只防止长时间运行无限增长，超过就整体清空（命中率会短暂下降，结果不变）。
const CACHE_LIMIT = 2000;
const brandCache = new Map();

// 供应商对象的字段名不统一：多数页面是 baseUrl，DSH 是 baseURL；
// 名称多数在 name 上，Cline / DSH 只有 displayName，OpenCode 用 id。
const providerBaseUrl = (provider) => String((provider && (provider.baseUrl || provider.baseURL)) || "");
const providerName = (provider) => {
  if (!provider) return "";
  for (const field of [provider.name, provider.displayName, provider.id]) {
    if (typeof field === "string" && field.trim()) return field.trim();
  }
  return "";
};

// 「这个供应商自己的」候选关键词：名称 + 域名按 . 与 - 切段。
// 只用于预设匹配失败后的兜底，不参与任何全局品牌词匹配。
const providerKeywords = (provider) => {
  if (!provider) return [];
  const words = [normalizeBrandName(providerName(provider))];
  for (const segment of brandHost(providerBaseUrl(provider)).split(/[.-]+/)) {
    words.push(normalizeBrandName(segment));
  }
  return [...new Set(words.filter((word) => word.length >= 4))];
};

// 模型 ID → 作者品牌；预设唯一命中时结论优先，未命中时才看模型 ID 是否含所属供应商的品牌词。
// provider 传入 { name, baseUrl | baseURL }，缺省时行为与旧路径完全一致。
export const modelBrandFor = (modelId, provider) => {
  const key = String(modelId || "").trim();
  if (!key) return null;
  const providerKey = provider ? `${providerName(provider)}\u0001${providerBaseUrl(provider)}` : "";
  const cacheKey = `${key}\u0000${providerKey}`;
  if (brandCache.has(cacheKey)) return brandCache.get(cacheKey);

  let brand = null;
  const result = findModelPreset(key);
  if (result && !result.ambiguous) {
    brand = modelBrand(result.preset);
  } else if (provider) {
    const owner = providerBrand(providerName(provider), providerBaseUrl(provider));
    if (owner && owner.mark) {
      const normalizedId = normalizeBrandName(key);
      if (providerKeywords(provider).some((word) => normalizedId.includes(word))) brand = owner;
    }
  }

  if (brandCache.size >= CACHE_LIMIT) brandCache.clear();
  brandCache.set(cacheKey, brand);
  return brand;
};

// 没有供应商上下文的调用点（Claude 候选、批量添加、模型弹窗）保持旧行为。
export const modelBrandById = (modelId) => modelBrandFor(modelId, null);
