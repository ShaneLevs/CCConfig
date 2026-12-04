// 智能体启停 ↔ uTools 动态指令同步
//
// 指令模型：plugin.json 静态声明会在 uTools 重启 / 插件更新 / 开发者工具重新导入后
// 全部回归注册表，停用 agent 的指令无法清除。因此 agent 指令**不做静态声明**
//（plugin.json 仅保留「通用配置」入口），全部在本模块内置规范定义（FEATURE_DEFINITIONS，
// 与原静态声明逐字段一致），由同步逻辑按启停状态动态注册（utools.setFeature）：
//   默认（未打开过插件）搜索框里没有 agent 指令；首次打开插件后按用户启停状态生成。
//
// 背景：uTools 提供动态指令 API：
//   utools.setFeature(feature) —— 设置/覆盖一个功能
//   utools.removeFeature(code) —— 从指令注册表移除一个功能（静态/动态统一注册表）
//   utools.getFeatures(codes?) —— 读取当前动态功能
//
// 本模块是「启停状态」与「uTools 指令注册表」之间的唯一同步点，幂等：
//   - 插件装载（preload 顶层执行，uTools 无 onPluginReady 回调）与每次进入（onPluginEnter）时
//     从 uTools DB 读取启停状态重放同步；
//   - 设置界面勾选变化时由渲染进程调用 syncAgentCommands 即时同步。
// 「通用配置」（commonConfig / installCommonSkill）为静态声明，永不参与启停。
//
// 指令文案固定中文：uTools 插件只服务国内用户，不跟随界面语言，也不提供英文别名。
const db = require('./db')
const i18n = require('./i18n')
const zhCNNative = i18n.readMessages('zh-CN', 'native')
const enUSNative = i18n.readMessages('en-US', 'native')
const SKILL_URL_REGEX =
  "/^https:\\/\\/(www\\.)?(skillhub\\.(tencent\\.com|cn)\\/skills\\/[\\w-]+(\\/[\\w-]+)?|modelscope\\.cn\\/skills\\/@[\\w-]+\\/[\\w-]+)$/";

const CMDS = {
  claudeConfig: ["Claude Code配置"],
  opencodeConfig: ["OpenCode配置"],
  piConfig: ["Pi Agents配置"],
  ompConfig: ["omp配置"],
  reasonixConfig: ["Reasonix配置"],
  codexConfig: ["Codex配置"],
  kimiConfig: ["Kimi Code配置"],
  minimaxConfig: ["MiniMax Code配置"],
  qoderConfig: ["Qoder配置"],
  zcodeConfig: ["ZCode配置"],
  hermesConfig: ["Hermes配置"],
  dshConfig: ["dsh配置"],
  grokConfig: ["Grok Build配置"],
  clineConfig: ["Cline配置"],
  commandcodeConfig: ["Command Code配置"],
};

const EXPLAINS = {
  claudeConfig: "Claude Code 配置管理工具",
  installClaudeSkill: "从 SkillHub/魔搭社区 安装 Claude Code Skill",
  opencodeConfig: "OpenCode 配置管理工具",
  installOpencodeSkill: "从 SkillHub/魔搭社区 安装 OpenCode Skill",
  piConfig: "Pi Agent 配置管理工具",
  installPiExtension: "安装 Pi Agent 扩展",
  ompConfig: "omp CLI 配置管理工具",
  reasonixConfig: "Reasonix 配置管理工具",
  codexConfig: "Codex 模型配置管理工具（Desktop / CLI）",
  kimiConfig: "Kimi Code 模型配置管理工具",
  minimaxConfig: "MiniMax Code 模型配置管理工具（CLI / Desktop）",
  qoderConfig: "Qoder 模型配置管理工具",
  zcodeConfig: "ZCode 模型配置管理工具",
  hermesConfig: "Hermes 模型配置管理工具",
  dshConfig: "DSH（DeepSeek Harness）模型配置管理工具",
  grokConfig: "Grok Build（xAI 官方 CLI）模型 / MCP / Skill 配置管理工具",
  clineConfig: "Cline（CLI / 桌面版）供应商 / 模型 / MCP / Skill 配置管理工具",
  commandcodeConfig: "Command Code 模型 / MCP / Skill / Taste 配置管理工具",
  switchSkillScene: "切换通用 Skill 场景（只启用该场景绑定的 Skill）",
};

const LABELS = {
  installClaudeSkill: "安装 Claude Code Skill",
  installOpencodeSkill: "安装 OpenCode Skill",
  installPiExtension: "安装 Pi Agent 扩展",
};

const PANEL_FEATURE_CODE = 'quickPanel'
// 末位保留旧名指令，老用户的搜索习惯继续命中
const PANEL_FEATURE_CMDS = ['AgentDeck 面板', '快捷面板', 'CCConfig 面板']

function getFeatureDefinitions() {
  return {
    claudeConfig: {
      code: "claudeConfig",
      explain: EXPLAINS.claudeConfig,
      icon: "icon-claude.png",
      cmds: CMDS.claudeConfig,
    },
    installClaudeSkill: {
      code: "installClaudeSkill",
      explain: EXPLAINS.installClaudeSkill,
      icon: "icon-claude.png",
      cmds: [
        {
          type: "regex",
          label: LABELS.installClaudeSkill,
          match: SKILL_URL_REGEX,
          minLength: 30,
          maxLength: 200,
        },
      ],
    },
    opencodeConfig: {
      code: "opencodeConfig",
      explain: EXPLAINS.opencodeConfig,
      icon: "icon-opencode.png",
      cmds: CMDS.opencodeConfig,
    },
    installOpencodeSkill: {
      code: "installOpencodeSkill",
      explain: EXPLAINS.installOpencodeSkill,
      icon: "icon-opencode.png",
      cmds: [
        {
          type: "regex",
          label: LABELS.installOpencodeSkill,
          match: SKILL_URL_REGEX,
          minLength: 30,
          maxLength: 200,
        },
      ],
    },
    piConfig: {
      code: "piConfig",
      explain: EXPLAINS.piConfig,
      icon: "icon-pi.png",
      cmds: CMDS.piConfig,
    },
    installPiExtension: {
      code: "installPiExtension",
      explain: EXPLAINS.installPiExtension,
      icon: "icon-pi.png",
      cmds: [
        {
          type: "regex",
          label: LABELS.installPiExtension,
          match: "/^pi\\s+install\\s+.+/",
          minLength: 12,
          maxLength: 200,
        },
      ],
    },
    ompConfig: {
      code: "ompConfig",
      explain: EXPLAINS.ompConfig,
      icon: "icon-omp.svg",
      cmds: CMDS.ompConfig,
    },
    reasonixConfig: {
      code: "reasonixConfig",
      explain: EXPLAINS.reasonixConfig,
      icon: "icon-reasonix.png",
      cmds: CMDS.reasonixConfig,
    },
    codexConfig: {
      code: "codexConfig",
      explain: EXPLAINS.codexConfig,
      icon: "icon-codex.png",
      cmds: CMDS.codexConfig,
    },
    kimiConfig: {
      code: "kimiConfig",
      explain: EXPLAINS.kimiConfig,
      icon: "icon-kimi.svg",
      cmds: CMDS.kimiConfig,
    },
    minimaxConfig: {
      code: "minimaxConfig",
      explain: EXPLAINS.minimaxConfig,
      icon: "icon-minimax.svg",
      cmds: CMDS.minimaxConfig,
    },
    qoderConfig: {
      code: "qoderConfig",
      explain: EXPLAINS.qoderConfig,
      icon: "icon-qoder.png",
      cmds: CMDS.qoderConfig,
    },
    zcodeConfig: {
      code: "zcodeConfig",
      explain: EXPLAINS.zcodeConfig,
      icon: "icon-zcode.png",
      cmds: CMDS.zcodeConfig,
    },
    hermesConfig: {
      code: "hermesConfig",
      explain: EXPLAINS.hermesConfig,
      icon: "icon-hermes.png",
      cmds: CMDS.hermesConfig,
    },
    dshConfig: {
      code: "dshConfig",
      explain: EXPLAINS.dshConfig,
      icon: "icon-dsh.png",
      cmds: CMDS.dshConfig,
    },
    grokConfig: {
      code: "grokConfig",
      explain: EXPLAINS.grokConfig,
      icon: "icon-grok.svg",
      cmds: CMDS.grokConfig,
    },
    clineConfig: {
      code: "clineConfig",
      explain: EXPLAINS.clineConfig,
      icon: "icon-cline.svg",
      cmds: CMDS.clineConfig,
    },
    commandcodeConfig: {
      code: "commandcodeConfig",
      explain: EXPLAINS.commandcodeConfig,
      icon: "icon-commandcode.svg",
      cmds: CMDS.commandcodeConfig,
    },
  };
}

// 各智能体 → 其启动命令对应的 feature code（同时覆盖「功能指令」与「匹配指令」）。
// 新增智能体时需同步补充此表与 FEATURE_DEFINITIONS；common（通用配置）不在此表，永不启停。
const AGENT_FEATURES = {
  claude: ["claudeConfig", "installClaudeSkill"],
  opencode: ["opencodeConfig", "installOpencodeSkill"],
  pi: ["piConfig", "installPiExtension"],
  omp: ["ompConfig"],
  reasonix: ["reasonixConfig"],
  codex: ["codexConfig"],
  kimi: ["kimiConfig"],
  minimax: ["minimaxConfig"],
  qoder: ["qoderConfig"],
  zcode: ["zcodeConfig"],
  hermes: ["hermesConfig"],
  dsh: ["dshConfig"],
  grok: ["grokConfig"],
  cline: ["clineConfig"],
  commandcode: ["commandcodeConfig", "installCommandCodeSkill"],
};

// 启停状态按设备区分同步（_<nativeId> 后缀，同 heatmap/mcp_disabled 先例）：
// 各机器性能/安装的 agent 不同，启停只对单机有意义；但数据层仍全量同步到其他机器供参考。
// 旧版共享文档 ccconfig_visible_agents 作为回退只读（首次在新设备上是拷）。
const VISIBLE_AGENTS_DB_BASE = "ccconfig_visible_agents";

function getNativeId() {
  try {
    return db.getNativeId() || "";
  } catch (e) {
    return "";
  }
}

function visibleAgentsDocId() {
  const id = getNativeId();
  return id ? `${VISIBLE_AGENTS_DB_BASE}_${id}` : VISIBLE_AGENTS_DB_BASE;
}

// 归一化启停状态：缺键默认启用（兼容未来新增 agent / 首次运行无记录）
function normalizeVisible(visible) {
  const result = {};
  Object.keys(AGENT_FEATURES).forEach((app) => {
    result[app] = visible ? visible[app] !== false : true;
  });
  return result;
}

// 按启停状态同步 uTools 指令注册表（幂等）：
//   启用 → setFeature(内置规范定义)，保证命令存在且为最新定义
//   停用 → removeFeature(code)，从搜索框移除（固定命令 + 匹配命令一并移除）
function syncAgentCommands(visible) {
  // 快捷面板与 agent 启停无关，但语种切换后要重放指令名与描述。
  syncQuickPanelFeature()
  const state = normalizeVisible(visible);
  const registered = [];
  const removed = [];
  const failed = [];
  const definitions = getFeatureDefinitions();
  Object.entries(AGENT_FEATURES).forEach(([app, codes]) => {
    const enabled = !!state[app];
    (codes || []).forEach((code) => {
      try {
        if (enabled) {
          const feature = definitions[code];
          if (!feature) {
            console.warn(`[commands] 缺少指令规范定义: ${code}`);
            return;
          }
          window.utools.setFeature(feature);
          registered.push(code);
        } else {
          window.utools.removeFeature(code);
          removed.push(code);
        }
      } catch (e) {
        failed.push({ code, error: String((e && e.message) || e) });
        console.error(`[commands] 同步指令失败: ${code}`, e);
      }
    });
  });
  return { ok: failed.length === 0, removed, registered, failed };
}

function syncQuickPanelFeature() {
  try {
    if (!require('./panel-support').isSupported()) {
      try { window.utools.removeFeature(PANEL_FEATURE_CODE) } catch (e) { /* ignore */ }
      return
    }
    const locale = i18n.getLocale()
    const dict = locale === 'en-US' ? enUSNative : zhCNNative
    const tray = (dict && dict.native && dict.native.tray) || {}
    const description = tray.quickPanelExplain || '打开 AgentDeck 快捷面板，支持配置全局快捷键'
    window.utools.setFeature({
      code: PANEL_FEATURE_CODE,
      description,
      explain: description,
      icon: 'gen.svg',
      mainHide: true,
      cmds: locale === 'en-US' ? ['AgentDeck Panel', 'CCConfig Panel', ...PANEL_FEATURE_CMDS] : PANEL_FEATURE_CMDS,
    })
  } catch (e) {
    console.error('[commands] 同步快捷面板指令失败:', e)
  }
}

// 通用 Skill 场景：一条动态功能指令承载全部场景名（text 指令命中时 payload 就是那条文案），
// 用户搜索「场景：写作」即可切换；场景增删改后由 common.js 重新注册。
// 不再提供「场景：关闭」（手动模式已从界面与指令里移除）。
const SKILL_SCENE_FEATURE_CODE = "switchSkillScene";

function getSkillSceneFeature() {
  let scenes = [];
  try {
    scenes = require("./common").getSkillScenes().scenes || [];
  } catch (e) {
    console.error("[commands] 读取 Skill 场景失败:", e);
  }
  if (!scenes.length) return null;
  const cmds = [];
  for (const scene of scenes) {
    cmds.push(`场景：${scene.name}`);
  }
  return {
    code: SKILL_SCENE_FEATURE_CODE,
    explain: EXPLAINS.switchSkillScene,
    icon: "gen.svg",
    cmds,
  };
}

// 重新注册场景指令：无场景时移除（避免搜索框里残留空指令）
function syncSkillSceneFeature() {
  try {
    const feature = getSkillSceneFeature();
    if (feature) window.utools.setFeature(feature);
    else window.utools.removeFeature(SKILL_SCENE_FEATURE_CODE);
    return { ok: true, feature };
  } catch (e) {
    console.error("[commands] 同步 Skill 场景指令失败:", e);
    return { ok: false, error: String((e && e.message) || e) };
  }
}

// 从 uTools DB 读取本机启停状态并同步（preload 装载 / onPluginEnter 自愈调用）
function initFromDb() {
  try {
    let visible = null;
    try {
      const docId = visibleAgentsDocId();
      let doc = null;
      try { doc = db.get(docId); } catch (e) { /* ignore */ }
      // 本机尚无记录：回退读旧版共享文档（旧文档可能仍含其他机器的状态，仅作种子）
      if (!doc && docId !== VISIBLE_AGENTS_DB_BASE) {
        try { doc = db.get(VISIBLE_AGENTS_DB_BASE); } catch (e) { /* ignore */ }
      }
      visible = doc && doc.visible ? doc.visible : null;
    } catch (e) {
      /* ignore */
    }
    const result = syncAgentCommands(visible);
    syncSkillSceneFeature();
    return result;
  } catch (e) {
    console.error("[commands] initFromDb 失败:", e);
    return { ok: false, error: String((e && e.message) || e) };
  }
}

module.exports = { syncAgentCommands, syncSkillSceneFeature, syncQuickPanelFeature, initFromDb };
