// 品牌匹配：把供应商名称 / Base URL / 模型预设映射到 models.dev 的 lab 或 provider 图标。
// 纯函数、不依赖 Vue 与 JSON，匹配逻辑可以单独测试；数据绑定见 ./modelBrands.js。
//
// 名称匹配刻意宽松（用户常写「DeepSeek 官方」「deepseek官方」「SiliconFlow CN」），
// 但只在唯一命中时返回图标，宁缺勿错。

// 归一化：小写、去掉标点与空白，并抹平常见后缀（官方 / 直连 / 中转）。
const NOISE = /(官方|直连|中转|国际|国内|official|direct|relay|proxy|proxies)/g;

export const normalizeBrandName = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(NOISE, "")
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "");

export const brandHost = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, "");
  } catch (e) {
    return "";
  }
};

export const prettifyBrandId = (id) =>
  String(id || "")
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => (part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
    .join(" ");

const namesOf = (id, entry) => [entry.name, id].map(normalizeBrandName).filter(Boolean);

// 多个候选撞名（如 Anthropic 既是 lab 又有同名 provider）时按 provider 优先：
// 用户填的是服务商，provider 条目的名字与图标更贴近「这个 Key 从哪来的」。
const pickUnique = (candidates) => {
  const unique = [...new Set(candidates.filter(Boolean))];
  if (unique.length <= 1) return unique[0] || null;
  const providers = unique.filter((key) => String(key).startsWith("provider:"));
  if (providers.length === 1) return providers[0];
  return null;
};

export const createBrandResolver = ({ logos = {}, labs = {}, providers = {}, aliases = {} } = {}) => {
  const labIds = Object.keys(labs);
  const providerIds = Object.keys(providers);

  const markOf = (logoKey) => {
    const mark = logoKey ? logos[logoKey] : null;
    return mark && mark.body ? mark : null;
  };

  const labBrand = (lab) => {
    const entry = lab && labs[lab];
    if (!entry) return null;
    return {
      key: `lab-${lab}`,
      kind: "lab",
      name: entry.name || prettifyBrandId(lab),
      mark: markOf(entry.logo),
    };
  };

  const providerBrand = (id) => {
    const entry = id && providers[id];
    if (!entry) return null;
    return {
      key: id,
      kind: "provider",
      name: entry.name || prettifyBrandId(id),
      mark: markOf(entry.logo),
    };
  };

  // 冲突时优先 provider（用户填的是服务商），再把 provider 名当作 lab 的展示名。
  const resolveByKey = (key) => {
    if (!key) return null;
    if (key.startsWith("lab:")) return labBrand(key.slice(4));
    if (key.startsWith("provider:")) return providerBrand(key.slice(9));
    return providerBrand(key) || labBrand(key);
  };

  const nameMatches = (value) => {
    const target = normalizeBrandName(value);
    if (!target) return [];
    const hits = [];
    for (const id of providerIds) {
      if (namesOf(id, providers[id]).includes(target)) hits.push(`provider:${id}`);
    }
    for (const id of labIds) {
      if (namesOf(id, labs[id]).includes(target)) hits.push(`lab:${id}`);
    }
    // 前缀匹配（「deepseek官方」→ DeepSeek）；长度足够才启用，避免 "ai" 命中一大片。
    if (hits.length === 0 && target.length >= 4) {
      for (const id of providerIds) {
        if (namesOf(id, providers[id]).some((field) => field.startsWith(target) || target.startsWith(field))) {
          hits.push(`provider:${id}`);
        }
      }
      for (const id of labIds) {
        if (namesOf(id, labs[id]).some((field) => field.startsWith(target) || target.startsWith(field))) {
          hits.push(`lab:${id}`);
        }
      }
    }
    return hits;
  };

  // 用户填写的供应商名 / Base URL → 品牌。名字命中优先（自定义中转也可能指向官方域名），
  // 名字认不出时再用域名，最后回落到中文别名表。
  const brandOfProvider = (name, baseUrl) => {
    const byName = pickUnique(nameMatches(name));
    if (byName) return resolveByKey(byName);

    const host = brandHost(baseUrl);
    if (host) {
      const byHost = pickUnique(
        providerIds
          .filter((id) => {
            const providerHost = brandHost(providers[id].baseUrl);
            return (
              providerHost &&
              (providerHost === host || host.endsWith(`.${providerHost}`) || providerHost.endsWith(`.${host}`))
            );
          })
          .map((id) => `provider:${id}`),
      );
      if (byHost) return resolveByKey(byHost);
    }

    const alias = aliases[normalizeBrandName(name)];
    if (alias) return resolveByKey(alias);

    // 名称里包含品牌词（「我的 deepseek 中转」）
    const target = normalizeBrandName(name);
    if (target.length >= 4) {
      const contained = pickUnique(
        Object.entries(aliases)
          .filter(([word]) => word.length >= 3 && target.includes(word))
          .map(([, key]) => key),
      );
      if (contained) return resolveByKey(contained);
    }
    return null;
  };

  // 模型预设：lab 是模型作者，图标优先；lab 认不出时退回渠道供应商（如 OpenCode 免费模型）。
  const brandOfPreset = (preset) => (preset ? labBrand(preset.lab) || providerBrand(preset.provider) : null);

  // 「添加供应商」候选：能直接给出 Base URL 与协议的条目，带图标的常用渠道排在前面。
  const pickerOptions = () =>
    providerIds
      .filter((id) => providers[id].pickable)
      .map((id) => ({ id, ...providers[id], mark: markOf(providers[id].logo) }))
      .sort(
        (a, b) =>
          Number(!!b.mark) - Number(!!a.mark) ||
          b.modelCount - a.modelCount ||
          a.id.localeCompare(b.id),
      );

  return {
    labs,
    providers,
    labBrand,
    providerBrand,
    brandOfProvider,
    brandOfPreset,
    pickerOptions,
    markOf,
    logoCount: Object.keys(logos).length,
  };
};
