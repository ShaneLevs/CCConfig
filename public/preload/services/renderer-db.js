// 渲染层专用 DB 视图：只暴露各页面实际使用的文档 ID 范围。
//
// preload 里的本地库本身可以读写全部文档（API Key、订阅 Cookie、统计缓存等），
// 直接把 localDb.db 挂到 window.ccconfigDb 等于把这些能力全部交给页面。
// 这里按业务白名单收窄：页面只能读写自己的配置/偏好文档，越界 ID 直接抛错。
const EXACT_IDS = new Set([
  "extra_field_keys",
  "ccconfig_active_config_id",
  "ccconfig_first_open_done",
  "ccconfig_group_order",
]);

const PREFIXES = [
  "ccconfig_config_",
  "ccconfig_commandcode_taste_project_",
];

// 按机器隔离的偏好文档：既允许旧共享档，也允许 `_<nativeId>` 后缀。
const MACHINE_BASES = [
  "ccconfig_locale",
  "ccconfig_dark_background",
  "ccconfig_stats_unit",
  "ccconfig_visible_agents",
];

const isAllowedDocId = (id) => {
  const value = String(id || "");
  if (!value || value.length > 512) return false;
  if (EXACT_IDS.has(value)) return true;
  if (PREFIXES.some((prefix) => value.startsWith(prefix))) return true;
  return MACHINE_BASES.some(
    (base) => value === base || value.startsWith(`${base}_`),
  );
};

const assertAllowedDocId = (id) => {
  const value = String(id || "");
  if (!isAllowedDocId(value)) {
    throw new Error("document id is not exposed to renderer");
  }
  return value;
};

const createRendererDb = (backend) => ({
  get(id) {
    return backend.get(assertAllowedDocId(id));
  },
  put(doc) {
    if (!doc || typeof doc !== "object") throw new Error("invalid document");
    assertAllowedDocId(doc._id);
    return backend.put(doc);
  },
  remove(idOrDoc, rev) {
    const id =
      typeof idOrDoc === "string"
        ? idOrDoc
        : idOrDoc && typeof idOrDoc === "object"
          ? idOrDoc._id
          : "";
    assertAllowedDocId(id);
    return backend.remove(idOrDoc, rev);
  },
  allDocs(arg) {
    const docs = backend.allDocs(arg) || [];
    return docs.filter((doc) => doc && isAllowedDocId(doc._id));
  },
});

module.exports = { createRendererDb, isAllowedDocId };
