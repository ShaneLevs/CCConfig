// 双形态 Agent 的安装状态摘要（设置 → Agent 显示）。
// CLI 与桌面版是两条安装路径（OpenCode 这类还共用同一份配置），任一存在即算已安装；
// 这里把已安装的形态并排显示，缺失的形态用「未检测到 X」标注，四种组合各有一行明确结果：
//   仅 CLI → CLI vX（未检测到客户端） / 仅桌面版 → 客户端 vY（未检测到 CLI）
//   两者都有 → CLI vX · 客户端 vY / 都没有 → 调用方显示「未安装」
// 单形态 Agent（forms 只有一段）返回空串，模板退回「已安装 · vX」。
export const summarizeInstallForms = (info, labels, t) => {
  const forms = info?.forms || {};
  const keys = Object.keys(forms);
  if (keys.length < 2) return "";
  const installed = keys.filter((k) => forms[k]?.installed);
  if (!installed.length) return "";
  const labelOf = (k) => labels[k] || k;
  const summary = installed
    .map((k) => `${labelOf(k)}${forms[k].version ? ` v${forms[k].version}` : ""}`)
    .join(" · ");
  const missing = keys.filter((k) => !forms[k]?.installed);
  if (!missing.length) return summary;
  return summary + t("agents.visibility.formMissingSuffix", { forms: missing.map(labelOf).join(" / ") });
};
