// 模型行的文案判定：主信息是显示名（人能认出的那个），次信息是模型 ID（能复制去调接口的那个）。
// 纯函数、不依赖 Vue 与网络，页面与守卫测试共用同一套规则。
import { findModelPreset } from "./modelPresets.js";

const clean = (value) => String(value ?? "").trim();

// 预设反查只接受 exact / alias：normalized 与 token 命中会丢版本、丢 free 之类的后缀，
// 例如 workbuddy/hy4flash-free 会被认成 Hy4 flash Free（token 命中）而不是它真正的名字。
export const presetDisplayName = (id) => {
  const key = clean(id);
  if (!key) return "";
  const result = findModelPreset(key);
  if (!result || result.ambiguous) return "";
  if (result.confidence !== "exact" && result.confidence !== "alias") return "";
  return clean(result.preset && result.preset.name);
};

// 返回 { primary, secondary: string[], title }：
// primary 是显示名（缺失时回落 ID），secondary 是记录里其余代表模型的字符串（模型 ID 在首位，
// 其后是页面传入的 extraIdFields，保持传入顺序）。
export const modelLabel = (
  record,
  { idField = "id", nameField = "name", extraIdFields = [], presetFallback = false } = {},
) => {
  const id = clean(record && record[idField]);
  if (!id) return { primary: "", secondary: [], title: "" };

  let name = clean(record && record[nameField]);
  if (!name && presetFallback) name = presetDisplayName(id);

  const primary = name || id;
  const secondary = [];
  const seen = new Set([primary]);
  const add = (value) => {
    const text = clean(value);
    if (!text || seen.has(text)) return;
    seen.add(text);
    secondary.push(text);
  };
  add(id);
  for (const field of extraIdFields) add(record && record[field]);
  return { primary, secondary, title: [primary, ...secondary].join("\n") };
};
