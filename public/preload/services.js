// uTools 与桌面版共用 ~/.ccconfig 本地文档库：先于其它 service 模块执行，
// 让 config / i18n / 统计等全部走同一份数据。
// 单测与 usage-worker 不走本入口，仍使用注入的 window.utools.db（见 services/db.js）。
try {
  const localDb = require("./services/local-db");
  localDb.getNativeId(); // 触发目录创建并验证可写
  globalThis.__CCCONFIG_USE_LOCAL_DB__ = true;
  if (typeof window !== "undefined") {
    window.ccconfigDb = require("./services/renderer-db").createRendererDb(localDb.db);
  }
  // uTools 旧宿主 DB → 共享库（桌面 sidecar 会按 __CCCONFIG_DESKTOP__ 跳过）
  var utoolsImportResult = require("./services/db-import").importUtoolsData();
} catch (error) {
  console.error("[local-db] 初始化失败，回退到 uTools DB:", error);
  globalThis.__CCCONFIG_USE_LOCAL_DB__ = false;
  if (typeof window !== "undefined" && window.utools) {
    window.ccconfigDb = require("./services/renderer-db").createRendererDb(window.utools.db);
  }
}

const db = require("./services/db");
const crypto = require("./services/crypto");
const config = require("./services/config");
const mcp = require("./services/mcp");
const opencode = require("./services/opencode");
const plugins = require("./services/plugins");
const usage = require("./services/usage");
const skills = require("./services/skills");
const skillsInstall = require("./services/skills-install");
const skillsSh = require("./services/skills-sh");
const claudeUsage = require("./services/claude-usage");
const usageAsync = require("./services/usage-async");
const pi = require("./services/pi");
const omp = require("./services/omp");
const ompUsage = require("./services/omp-usage");
const reasonix = require("./services/reasonix");
const reasonixUsage = require("./services/reasonix-usage");
const kimi = require("./services/kimi");
const kimiUsage = require("./services/kimi-usage");
const minimax = require("./services/minimax");
const qoder = require("./services/qoder");
const zcode = require("./services/zcode");
const hermes = require("./services/hermes");
const dsh = require("./services/dsh");
const dshUsage = require("./services/dsh-usage");
const codex = require("./services/codex");
const grok = require("./services/grok");
const cline = require("./services/cline");
const commandCode = require("./services/command-code");
const common = require("./services/common");
const connectionTest = require("./services/connection-test");
const dispatch = require("./services/dispatch");
const commands = require("./services/commands");
const i18n = require("./services/i18n");
const autoroute = require("./services/autoroute");
const subscriptions = require("./services/subscriptions");
const dbMigrate = require("./services/db-migrate");
const utoolsSync = require("./services/utools-sync");
const agentInfo = require("./services/agent-info");
const panel = require("./services/panel");
const panelSupport = require("./services/panel-support");

const {
  readClaudeSettings,
  writeClaudeSettings,
  getClaudeSettingsPath,
  readClaudeJson,
  writeClaudeJson,
  getClaudeJsonPath,
  getNativeId,
  getMcpServers,
  upsertMcpServer,
  deleteMcpServer,
  getClaudeMcpPath,
  openClaudeMcpFile,
  compressConfigs,
  decompressConfigs,
  saveOverriddenEnv,
  getOverriddenEnv,
  saveHeatmapHistory,
  getHeatmapHistory,
} = config;

const {
  getDisabledMcpServers,
  disableMcpServer,
  enableMcpServer,
  deleteDisabledMcpServer,
  getAllMcpServersWithStatus,
  getMcpServerTools,
} = mcp;

const { encrypt, decrypt, encryptString, decryptString } = crypto;

const {
  getOpencodeConfigPath,
  readOpencodeConfig,
  writeOpencodeConfig,
  getOpencodeProviders,
  setOpencodeProvider,
  setOpencodeProviders,
  removeOpencodeProvider,
  getOpencodeMcpServers,
  setOpencodeMcpServer,
  removeOpencodeMcpServer,
  getOpencodePlugins,
  setOpencodePlugins,
  addOpencodePlugin,
  removeOpencodePlugin,
  installOpencodePlugin,
  uninstallOpencodePlugin,
  getOpencodeSkills,
  getOpencodeSkillsPath,
  deleteOpencodeSkill,
} = opencode;

window.services = {
  getNativeId,
  // 一次性数据迁移（旧命名 ccswitch → ccconfig）：装载期已自动跑过，暴露出来供调试/测试手动触发
  migrateLegacyData: dbMigrate.migrateLegacyData,
  getLocale: i18n.getLocale,
  setLocale: (locale) => i18n.setLocale(locale),
  getDisabledMcpServers,
  disableMcpServer,
  enableMcpServer,
  deleteDisabledMcpServer,
  getAllMcpServersWithStatus,
  readClaudeSettings,
  writeClaudeSettings,
  getClaudeSettingsPath,
  readClaudeJson,
  writeClaudeJson,
  getClaudeJsonPath,
  getMcpServers,
  upsertMcpServer,
  deleteMcpServer,
  getClaudeMcpPath,
  openClaudeMcpFile,
  getMcpServerTools,
  encryptKey: encrypt,
  decryptKey: decrypt,
  saveOverriddenEnv,
  getOverriddenEnv,
  saveHeatmapHistory,
  getHeatmapHistory,
  compressConfigs,
  decompressConfigs,
  encryptString,
  decryptString,

  // ==================== Skills（扫描 / 启停 / 路径） ====================
  // 显式列出对外方法，避免 ...skills 把模块内部辅助函数一起挂到 window。
  getSkills: skills.getSkills,
  disableSkill: skills.disableSkill,
  enableSkill: skills.enableSkill,
  deleteSkill: skills.deleteSkill,
  disableProjectSkill: skills.disableProjectSkill,
  enableProjectSkill: skills.enableProjectSkill,
  deleteProjectSkill: skills.deleteProjectSkill,
  moveProjectSkillToGlobal: skills.moveProjectSkillToGlobal,
  getSkillMdPath: skills.getSkillMdPath,
  getSkillDirPath: skills.getSkillDirPath,
  getSkillsPath: skills.getSkillsPath,
  openProjectSkillsDir: skills.openProjectSkillsDir,

  // ==================== Skills Install（SkillHub / ModelScope → Claude / OpenCode / 通用） ====================
  ...skillsInstall,

  // ==================== Skills.sh（详情页链接 / npx 命令 → 通用 ~/.agents/skills） ====================
  fetchSkillsShInfo: skillsSh.fetchSkillsShInfo,
  installCommonSkillFromSkillsSh: skillsSh.installCommonSkillFromSkillsSh,
  isSkillsShInput: skillsSh.isSkillsShInput,

  // ==================== Claude Usage（JSONL 统计 / 热力图 / MCP 调用） ====================
  readClaudeUsage: claudeUsage.readClaudeUsage,
  readPersistedUsage: claudeUsage.readPersistedUsage,
  getMcpUsage: claudeUsage.getMcpUsage,
  copyClaudeCommand: claudeUsage.copyClaudeCommand,

  // ==================== Usage Async（后台线程统计，避免阻塞渲染层） ====================
  ...usageAsync,

  // ==================== OpenCode ====================
  getOpencodeConfigPath,
  readOpencodeConfig,
  writeOpencodeConfig,
  getOpencodeProviders,
  setOpencodeProvider,
  setOpencodeProviders,
  removeOpencodeProvider,
  getOpencodeMcpServers,
  setOpencodeMcpServer,
  removeOpencodeMcpServer,
  getOpencodePlugins,
  setOpencodePlugins,
  addOpencodePlugin,
  removeOpencodePlugin,
  installOpencodePlugin,
  uninstallOpencodePlugin,
  searchOpencodePlugins: opencode.searchOpencodePlugins,
  readOpencodeUsage: opencode.readOpencodeUsage,
  getOpencodeSkills,
  getOpencodeSkillsPath,
  deleteOpencodeSkill,

  // ==================== Plugins ====================

  listMarketplaces: plugins.listMarketplaces,
  addMarketplace: plugins.addMarketplace,
  removeMarketplace: plugins.removeMarketplace,
  updateMarketplace: plugins.updateMarketplace,
  listMarketplacePlugins: plugins.listMarketplacePlugins,
  listInstalledPlugins: plugins.listInstalledPlugins,
  installPlugin: plugins.installPlugin,
  uninstallPlugin: plugins.uninstallPlugin,
  enablePlugin: plugins.enablePlugin,
  disablePlugin: plugins.disablePlugin,
  updatePlugin: plugins.updatePlugin,
  getPluginsDir: plugins.getPluginsDir,
  openPluginsDir: plugins.openPluginsDir,
  getInstalledPluginComponents: plugins.getInstalledPluginComponents,
  validatePluginName: plugins.validatePluginName,
  validateScope: plugins.validateScope,

  // ==================== Pi Agent ====================

  readPiSettings: pi.readPiSettings,
  writePiSettings: pi.writePiSettings,
  readPiModels: pi.readPiModels,
  writePiModels: pi.writePiModels,
  getPiProviderList: pi.getPiProviderList,
  setPiDefaultProvider: pi.setPiDefaultProvider,
  setPiDefaultModel: pi.setPiDefaultModel,
  updatePiProvider: pi.updatePiProvider,
  updatePiModel: pi.updatePiModel,
  addPiProvider: pi.addPiProvider,
  deletePiProvider: pi.deletePiProvider,
  addPiModel: pi.addPiModel,
  deletePiModel: pi.deletePiModel,
  getPiExtensions: pi.getPiExtensions,
  setPiExtensionEnabled: pi.setPiExtensionEnabled,
  getPiExtensionDetail: pi.getPiExtensionDetail,
  setPiPackageResourceEnabled: pi.setPiPackageResourceEnabled,
  installPiExtension: pi.installPiExtension,
  uninstallPiExtension: pi.uninstallPiExtension,
  updatePiExtensions: pi.updatePiExtensions,
  fetchPiDevPackages: pi.fetchPiDevPackages,
  fetchPiDevPackage: pi.fetchPiDevPackage,
  isPiInstalled: pi.isPiInstalled,
  getPiSkills: pi.getPiSkills,
  getPiMcpServers: pi.getPiMcpServers,
  fetchProviderModels: pi.fetchProviderModels,
  readPiUsage: pi.readPiUsage,
  // 「通用」统计页：打开时先采集各 agent 最新数据落库，再纯读 DB 合并展示
  collectCommonUsage() {
    const collected = {}
    try {
      const s = this.readClaudeUsage(true)
      collected.claude = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Claude 采集失败:', e); collected.claude = false }
    try {
      const s = opencode.readOpencodeUsage()
      collected.opencode = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] OpenCode 采集失败:', e); collected.opencode = false }
    try {
      const s = pi.readPiUsage()
      collected.pi = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Pi 采集失败:', e); collected.pi = false }
    try {
      const s = codex.readCodexUsage()
      collected.codex = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Codex 采集失败:', e); collected.codex = false }
    try {
      const s = ompUsage.readOmpUsage()
      collected.omp = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] omp 采集失败:', e); collected.omp = false }
    try {
      const s = kimiUsage.readKimiUsage()
      collected.kimi = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Kimi 采集失败:', e); collected.kimi = false }
    try {
      const s = minimax.readMinimaxUsage()
      collected.minimax = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] MiniMax 采集失败:', e); collected.minimax = false }
    try {
      const s = dshUsage.readDshUsage()
      collected.dsh = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] DSH 采集失败:', e); collected.dsh = false }
    try {
      const s = zcode.readZcodeUsage()
      collected.zcode = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] ZCode 采集失败:', e); collected.zcode = false }
    try {
      const s = grok.readGrokUsage()
      collected.grok = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Grok 采集失败:', e); collected.grok = false }
    try {
      const s = cline.readClineUsage()
      collected.cline = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Cline 采集失败:', e); collected.cline = false }
    try {
      const s = commandCode.readCommandCodeUsage()
      collected.commandcode = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Command Code 采集失败:', e); collected.commandcode = false }
    try {
      const s = reasonixUsage.readReasonixUsage()
      collected.reasonix = (s?.contributions || []).some(d => (d.tokens || 0) > 0)
    } catch (e) { console.warn('[common usage] Reasonix 采集失败:', e); collected.reasonix = false }
    return collected
  },
  // 「通用」统计页异步版：采集在后台线程串行执行，完成后纯读 DB 合并；
  // 任一 agent 采集失败不中断整体，只警告。force 只在用户点刷新时传 true，
  // 自动进入页面走缓存（Claude 的 signature 命中就不再全量解析 JSONL）。
  async collectCommonUsageAsync(force = false) {
    const collected = {}
    const tryCollect = async (key, fn) => {
      try {
        const s = await fn()
        collected[key] = (s?.contributions || []).some((d) => (d.tokens || 0) > 0)
      } catch (e) {
        console.warn(`[common usage] ${key} 采集失败:`, e)
        collected[key] = false
      }
    }
    await Promise.all([
      tryCollect('claude', () => usageAsync.readClaudeUsageAsync(!!force)),
      tryCollect('opencode', () => usageAsync.readOpencodeUsageAsync()),
      tryCollect('pi', () => usageAsync.readPiUsageAsync()),
      tryCollect('codex', () => usageAsync.readCodexUsageAsync()),
      tryCollect('omp', () => usageAsync.readOmpUsageAsync()),
      tryCollect('kimi', () => usageAsync.readKimiUsageAsync()),
      tryCollect('minimax', () => usageAsync.readMinimaxUsageAsync()),
      tryCollect('dsh', () => usageAsync.readDshUsageAsync()),
      tryCollect('zcode', () => usageAsync.readZcodeUsageAsync()),
      tryCollect('grok', () => usageAsync.readGrokUsageAsync()),
      tryCollect('cline', () => usageAsync.readClineUsageAsync()),
      tryCollect('commandcode', () => usageAsync.readCommandCodeUsageAsync()),
      tryCollect('reasonix', () => usageAsync.readReasonixUsageAsync()),
    ])
    return collected
  },
  readCommonUsage: usage.readAllAgentUsage,
  // 统计页快速路径异步版：合并历史档在 worker 里做，页面首屏不被大对象构建阻塞
  readCommonUsageAsync: usageAsync.readCommonUsageAsync,
  // 桌面版托盘弹窗：最近 N 天按模型 / Agent 拆好的柱状图数据
  readCommonUsageForTray: usage.readCommonUsageForTray,
  // 各 agent 统计页的快速路径：纯读落库历史重建统计（不解析源文件），无历史返回 null
  // （pi / opencode 统计页此前直接调用本方法但未在此暴露，快速路径一直静默失败）
  readAgentUsageFromHistory: usageAsync.readAgentUsageFromHistory,
  openPiDir: pi.openPiDir,
  openPiExtDir: pi.openPiExtDir,
  resolvePiPath: pi.resolvePiPath,

  // ==================== omp ====================

  getOmpDir: omp.getOmpDir,
  getOmpSessionsDir: ompUsage.getOmpSessionsDir,
  readOmpModelRoles: omp.readOmpModelRoles,
  writeOmpModelRoles: omp.writeOmpModelRoles,
  parseOmpModelRef: omp.parseOmpModelRef,
  getOmpModelRoleRefs: omp.getOmpModelRoleRefs,
  readOmpModels: omp.readOmpModels,
  writeOmpModels: omp.writeOmpModels,
  getOmpProviderList: omp.getOmpProviderList,
  addOmpProvider: omp.addOmpProvider,
  updateOmpProvider: omp.updateOmpProvider,
  deleteOmpProvider: omp.deleteOmpProvider,
  addOmpModel: omp.addOmpModel,
  updateOmpModel: omp.updateOmpModel,
  deleteOmpModel: omp.deleteOmpModel,
  openOmpDir: omp.openOmpDir,
  isOmpInstalled: omp.isOmpInstalled,
  // omp 用量统计：读会话 JSONL（含 gc 归档）或只回放落库历史
  readOmpUsageAsync: usageAsync.readOmpUsageAsync,
  readOmpUsage: ompUsage.readOmpUsage,
  readOmpUsageFromHistory: ompUsage.readOmpUsageFromHistory,
  openOmpSessionsDir: ompUsage.openOmpSessionsDir,

  // ==================== Codex（Desktop / CLI 模型配置） ====================

  getCodexDir: codex.getCodexDir,
  getCodexConfigPath: codex.getCodexConfigPath,
  getCodexModelsJsonPath: codex.getCodexModelsJsonPath,
  getCodexProviderList: codex.getCodexProviderList,
  addCodexProvider: codex.addCodexProvider,
  updateCodexProvider: codex.updateCodexProvider,
  deleteCodexProvider: codex.deleteCodexProvider,
  getCodexCurrent: codex.getCodexCurrent,
  setCodexDefaultModel: codex.setCodexDefaultModel,
  setCodexReasoningEffort: codex.setCodexReasoningEffort,
  setCodexApiAuth: codex.setCodexApiAuth,
  setCodexActiveConfig: codex.setCodexActiveConfig,
  getCodexProviderModelsMap: codex.getCodexProviderModelsMap,
  getCodexProviderModelConfigsMap: codex.getCodexProviderModelConfigsMap,
  addCodexModel: codex.addCodexModel,
  updateCodexModel: codex.updateCodexModel,
  deleteCodexModel: codex.deleteCodexModel,
  syncCodexModelCatalog: codex.syncCodexModelCatalog,
  disableCodexCatalog: codex.disableCodexCatalog,
  openCodexDir: codex.openCodexDir,
  resetCodexConfig: codex.resetCodexConfig,
  // Promise：实际执行 codex --version，不再把残留的 ~/.codex 目录当作已安装
  isCodexInstalled: codex.isCodexInstalled,
  readCodexUsage: codex.readCodexUsage,
  readCodexUsageAsync: usageAsync.readCodexUsageAsync,

  // ==================== 通用配置（主数据库） ====================

  readCommonProviders: common.readCommonProviders,
  // 托盘弹窗的网关模型选择：只给供应商名与模型清单（不含 apiKey）
  getGatewayRouteOptions: common.getGatewayRouteOptions,
  writeCommonProviders: common.writeCommonProviders,
  getCommonProviderList: common.getCommonProviderList,
  addCommonProvider: common.addCommonProvider,
  updateCommonProvider: common.updateCommonProvider,
  deleteCommonProvider: common.deleteCommonProvider,
  addCommonModel: common.addCommonModel,
  addCommonModels: common.addCommonModels,
  updateCommonModel: common.updateCommonModel,
  deleteCommonModel: common.deleteCommonModel,
  // 供应商连接测试：按模型配置的 API 类型发一次最小流式请求，返回首字延时 / 错误
  testCommonModelConnection: connectionTest.testCommonModelConnection,
  // 通用 MCP：云端主档 + 本机启用开关（开启写入本地镜像文件，关闭从本地移除）
  listCommonMcpServers: common.listCommonMcpServers,
  upsertCommonMcpServer: common.upsertCommonMcpServer,
  deleteCommonMcpServer: common.deleteCommonMcpServer,
  setCommonMcpEnabled: common.setCommonMcpEnabled,
  // 本地镜像存放位置（预置多选 + 自定义，按机器隔离）
  getLocalMcpTargetPaths: common.getLocalMcpTargetPaths,
  getLocalMcpTargetsInfo: common.getLocalMcpTargetsInfo,
  saveLocalMcpTargets: common.saveLocalMcpTargets,
  syncLocalMcpTargets: common.syncLocalMcpTargets,
  selectLocalMcpTargetFile: common.selectLocalMcpTargetFile,
  resolveMcpPath: common.resolveMcpPath,
  toDisplayMcpPath: common.toDisplayMcpPath,
  readCommonSkills: common.readCommonSkills,
  openCommonSkillsDir: common.openCommonSkillsDir,
  getCommonSkillsPath: common.getCommonSkillsPath,
  setCommonSkillEnabled: common.setCommonSkillEnabled,
  deleteCommonSkill: common.deleteCommonSkill,
  // 通用 Skill 场景：按用途绑定一组 Skill，切换后只启用绑定的那些
  getSkillScenes: common.getSkillScenes,
  saveSkillScene: common.saveSkillScene,
  deleteSkillScene: common.deleteSkillScene,
  switchSkillScene: common.switchSkillScene,
  // 通用库 provider + model → 各 Agent 模型配置下发
  dispatchCommonModel: dispatch.dispatchCommonModel,
  // 自动网关：本地模型代理（配置 / 启停 / 状态 / 下发）
  readAutoRouteConfig: autoroute.readAutoRouteConfig,
  writeAutoRouteConfig: autoroute.writeAutoRouteConfig,
  resolveAutoRouteModels: autoroute.resolveAutoRouteModels,
  startAutoRoute: autoroute.startAutoRoute,
  stopAutoRoute: autoroute.stopAutoRoute,
  setAutoRouteEnabled: autoroute.setAutoRouteEnabled,
  getAutoRouteStatus: autoroute.getAutoRouteStatus,
  dispatchAutoRoute: dispatch.dispatchAutoRoute,

  // ==================== 智能体启停 ↔ uTools 指令同步 ====================
  // 按启停状态增删各 agent 的启动命令（功能指令 + 匹配指令），详见 services/commands.js
  syncAgentCommands: commands.syncAgentCommands,
  syncQuickPanelFeature: commands.syncQuickPanelFeature,

  getReasonixConfigPath: reasonix.getReasonixConfigPath,
  readReasonixConfig: reasonix.readReasonixConfig,
  writeReasonixConfig: reasonix.writeReasonixConfig,
  getReasonixProviderList: reasonix.getReasonixProviderList,
  addReasonixProvider: reasonix.addReasonixProvider,
  updateReasonixProvider: reasonix.updateReasonixProvider,
  deleteReasonixProvider: reasonix.deleteReasonixProvider,
  addReasonixModel: reasonix.addReasonixModel,
  deleteReasonixModel: reasonix.deleteReasonixModel,
  setReasonixModelOverride: reasonix.setReasonixModelOverride,
  getReasonixDefaultModel: reasonix.getReasonixDefaultModel,
  setReasonixDefaultModel: reasonix.setReasonixDefaultModel,
  readReasonixEnv: reasonix.readReasonixEnv,
  getReasonixApiKey: reasonix.getReasonixApiKey,
  writeReasonixEnvKey: reasonix.writeReasonixEnvKey,
  deleteReasonixEnvKey: reasonix.deleteReasonixEnvKey,
  generateReasonixApiKeyEnv: reasonix.generateReasonixApiKeyEnv,
  openReasonixDir: reasonix.openReasonixDir,
  isReasonixInstalled: reasonix.isReasonixInstalled,
  readReasonixUsageAsync: usageAsync.readReasonixUsageAsync,
  readReasonixUsageFromHistory: usageAsync.readReasonixUsageFromHistory,
  getReasonixStatsDir: reasonixUsage.getReasonixStatsDir,
  openReasonixStatsDir: reasonixUsage.openReasonixStatsDir,
  // ==================== Kimi Code（~/.kimi-code/config.toml，模型配置 + 使用统计） ====================
  getKimiConfigPath: kimi.getKimiConfigPath,
  readKimiConfig: kimi.readKimiConfig,
  writeKimiConfig: kimi.writeKimiConfig,
  getKimiProviderList: kimi.getKimiProviderList,
  addKimiProvider: kimi.addKimiProvider,
  updateKimiProvider: kimi.updateKimiProvider,
  deleteKimiProvider: kimi.deleteKimiProvider,
  getKimiModelList: kimi.getKimiModelList,
  addKimiModel: kimi.addKimiModel,
  updateKimiModel: kimi.updateKimiModel,
  deleteKimiModel: kimi.deleteKimiModel,
  getKimiDefaultModel: kimi.getKimiDefaultModel,
  setKimiDefaultModel: kimi.setKimiDefaultModel,
  openKimiDir: kimi.openKimiDir,
  isKimiInstalled: kimi.isKimiInstalled,
  readKimiUsageAsync: usageAsync.readKimiUsageAsync,
  getKimiSessionsDir: kimiUsage.getKimiSessionsDir,
  openKimiSessionsDir: kimiUsage.openKimiSessionsDir,

  // ==================== MiniMax Code（~/.minimax/config.yaml，仅模型配置） ====================
  getMinimaxConfigPath: minimax.getMinimaxConfigPath,
  getMinimaxProviderList: minimax.getMinimaxProviderList,
  addMinimaxProvider: minimax.addMinimaxProvider,
  updateMinimaxProvider: minimax.updateMinimaxProvider,
  deleteMinimaxProvider: minimax.deleteMinimaxProvider,
  addMinimaxModel: minimax.addMinimaxModel,
  updateMinimaxModel: minimax.updateMinimaxModel,
  deleteMinimaxModel: minimax.deleteMinimaxModel,
  getMinimaxDefaultModel: minimax.getMinimaxDefaultModel,
  setMinimaxDefaultModel: minimax.setMinimaxDefaultModel,
  isMinimaxDefaultModel: minimax.isMinimaxDefaultModel,
  openMinimaxDir: minimax.openMinimaxDir,
  isMinimaxInstalled: minimax.isMinimaxInstalled,
  readMinimaxUsageAsync: usageAsync.readMinimaxUsageAsync,
  getMinimaxSessionsDir: minimax.getMinimaxSessionsDir,

  // ==================== Qoder（~/.qoder 与 ~/.qoder-cn 的 settings.json，仅模型配置） ====================
  getQoderProviderList: qoder.getQoderProviderList,
  addQoderProvider: qoder.addQoderProvider,
  updateQoderProvider: qoder.updateQoderProvider,
  deleteQoderProvider: qoder.deleteQoderProvider,
  addQoderModel: qoder.addQoderModel,
  updateQoderModel: qoder.updateQoderModel,
  deleteQoderModel: qoder.deleteQoderModel,
  getQoderDefaultModel: qoder.getQoderDefaultModel,
  setQoderDefaultModel: qoder.setQoderDefaultModel,
  openQoderDir: qoder.openQoderDir,
  isQoderInstalled: qoder.isQoderInstalled,
  QODER_PROTOCOLS: qoder.PROTOCOL_VALUES,
  QODER_EFFORTS: qoder.EFFORT_VALUES,

  // ==================== ZCode（~/.zcode/v2/provider_config.json，仅自定义模型） ====================
  getZcodeProviderList: zcode.getZcodeProviderList,
  addZcodeProvider: zcode.addZcodeProvider,
  updateZcodeProvider: zcode.updateZcodeProvider,
  deleteZcodeProvider: zcode.deleteZcodeProvider,
  addZcodeModel: zcode.addZcodeModel,
  updateZcodeModel: zcode.updateZcodeModel,
  deleteZcodeModel: zcode.deleteZcodeModel,
  getZcodeDefaultModel: zcode.getZcodeDefaultModel,
  setZcodeDefaultModel: zcode.setZcodeDefaultModel,
  openZcodeDir: zcode.openZcodeDir,
  openZcodeConfigFile: zcode.openZcodeConfigFile,
  isZcodeInstalled: zcode.isZcodeInstalled,
  readZcodeUsage: zcode.readZcodeUsage,
  readZcodeUsageFromHistory: zcode.readZcodeUsageFromHistory,
  getZcodeUsageDbPath: zcode.getZcodeUsageDbPath,
  ZCODE_API_TYPES: zcode.ZCODE_API_TYPES,
  ZCODE_ACCESS_TYPES: zcode.ZCODE_ACCESS_TYPES,

  // ==================== Grok Build（~/.grok/config.toml，模型 / MCP / Skill / 统计） ====================
  getGrokHome: grok.getGrokHome,
  getGrokConfigPath: grok.getGrokConfigPath,
  getGrokModelList: grok.getGrokModelList,
  getGrokUngroupedModels: grok.getGrokUngroupedModels,
  getGrokProviderList: grok.getGrokProviderList,
  addGrokProvider: grok.addGrokProvider,
  updateGrokProvider: grok.updateGrokProvider,
  deleteGrokProvider: grok.deleteGrokProvider,
  addGrokModel: grok.addGrokModel,
  updateGrokModel: grok.updateGrokModel,
  deleteGrokModel: grok.deleteGrokModel,
  getGrokDefaultModel: grok.getGrokDefaultModel,
  setGrokDefaultModel: grok.setGrokDefaultModel,
  openGrokDir: grok.openGrokDir,
  openGrokConfigFile: grok.openGrokConfigFile,
  openGrokSessionsDir: grok.openGrokSessionsDir,
  isGrokInstalled: grok.isGrokInstalled,
  GROK_API_BACKENDS: grok.GROK_API_BACKENDS,
  // MCP（[mcp_servers.<name>] + 顶层 disabled_mcp_servers）
  getGrokMcpServers: grok.getGrokMcpServers,
  setGrokMcpServer: grok.setGrokMcpServer,
  setGrokMcpEnabled: grok.setGrokMcpEnabled,
  deleteGrokMcpServer: grok.deleteGrokMcpServer,
  grokMcpConfigFor: grok.toGenericMcpConfig,
  // Skill（~/.grok/skills + .disabled）
  getGrokSkills: grok.getGrokSkills,
  setGrokSkillEnabled: grok.setGrokSkillEnabled,
  deleteGrokSkill: grok.deleteGrokSkill,
  getGrokSkillsDir: grok.getGrokSkillsDir,
  // 使用统计（~/.grok/sessions/<cwd>/<session>/usage.json）
  readGrokUsage: grok.readGrokUsage,
  readGrokUsageFromHistory: grok.readGrokUsageFromHistory,
  getGrokSessionsDir: grok.getGrokSessionsDir,

  // ==================== Cline（~/.cline/data/settings，供应商 / 模型 / MCP / Skill / 统计） ====================
  getClineDir: cline.getClineDir,
  getClineDataDir: cline.getClineDataDir,
  getClineProvidersPath: cline.getClineProvidersPath,
  getClineModelsPath: cline.getClineModelsPath,
  // 供应商（providers.json）
  getClineProviderList: cline.getClineProviderList,
  getClineActiveProvider: cline.getClineActiveProvider,
  getClineDanglingActiveProvider: cline.getClineDanglingActiveProvider,
  addClineProvider: cline.addClineProvider,
  updateClineProvider: cline.updateClineProvider,
  deleteClineProvider: cline.deleteClineProvider,
  setClineActiveProvider: cline.setClineActiveProvider,
  // 推理档位（providers.json settings.reasoning；写错会被 Cline 整条丢弃）
  setClineReasoning: cline.setClineReasoning,
  CLINE_REASONING_EFFORTS: cline.CLINE_REASONING_EFFORTS,
  // 模型（models.json）
  getClineModelList: cline.getClineModelList,
  addClineModel: cline.addClineModel,
  updateClineModel: cline.updateClineModel,
  deleteClineModel: cline.deleteClineModel,
  setClineDefaultModel: cline.setClineDefaultModel,
  openClineDir: cline.openClineDir,
  openClineProvidersFile: cline.openClineProvidersFile,
  isClineInstalled: cline.isClineInstalled,
  CLINE_CAPABILITIES: cline.CLINE_CAPABILITIES,
  // MCP（cline_mcp_settings.json，与 IDE 扩展共享）
  getClineMcpServers: cline.getClineMcpServers,
  setClineMcpServer: cline.setClineMcpServer,
  setClineMcpEnabled: cline.setClineMcpEnabled,
  deleteClineMcpServer: cline.deleteClineMcpServer,
  openClineMcpFile: cline.openClineMcpFile,
  clineMcpConfigFor: cline.toGenericClineMcp,
  // Skill（~/.cline/skills + .disabled）
  getClineSkills: cline.getClineSkills,
  setClineSkillEnabled: cline.setClineSkillEnabled,
  deleteClineSkill: cline.deleteClineSkill,
  getClineSkillsDir: cline.getClineSkillsDir,
  // 使用统计（~/.cline/data/sessions/<id>/<id>.json）
  readClineUsage: cline.readClineUsage,
  readClineUsageFromHistory: cline.readClineUsageFromHistory,
  getClineSessionsDir: cline.getClineSessionsDir,
  openClineSessionsDir: cline.openClineSessionsDir,

  // ==================== Command Code（~/.commandcode/{providers,settings,auth}.json + mcp.json + taste） ====================
  getCommandCodeHome: commandCode.getCommandCodeHome,
  getCommandCodeProvidersPath: commandCode.getCommandCodeProvidersPath,
  CC_APIS: commandCode.CC_APIS,
  CC_EFFORTS: commandCode.CC_EFFORTS,
  // Provider / Model（providers.json）+ API Key（auth.json）
  getCommandCodeProviderList: commandCode.getCommandCodeProviderList,
  addCommandCodeProvider: commandCode.addCommandCodeProvider,
  updateCommandCodeProvider: commandCode.updateCommandCodeProvider,
  deleteCommandCodeProvider: commandCode.deleteCommandCodeProvider,
  addCommandCodeModel: commandCode.addCommandCodeModel,
  updateCommandCodeModel: commandCode.updateCommandCodeModel,
  deleteCommandCodeModel: commandCode.deleteCommandCodeModel,
  getCommandCodeDefaultModel: commandCode.getCommandCodeDefaultModel,
  setCommandCodeDefaultModel: commandCode.setCommandCodeDefaultModel,
  setCommandCodeApiKey: commandCode.setCommandCodeApiKey,
  clearCommandCodeApiKey: commandCode.clearCommandCodeApiKey,
  // MCP（~/.commandcode/mcp.json，仅 user scope）
  getCommandCodeMcpServers: commandCode.getCommandCodeMcpServers,
  setCommandCodeMcpServer: commandCode.setCommandCodeMcpServer,
  setCommandCodeMcpEnabled: commandCode.setCommandCodeMcpEnabled,
  deleteCommandCodeMcpServer: commandCode.deleteCommandCodeMcpServer,
  getCommandCodeMcpConfigFor: commandCode.getCommandCodeMcpConfigFor,
  // Skill（~/.commandcode/skills + .disabled）
  getCommandCodeSkills: commandCode.getCommandCodeSkills,
  setCommandCodeSkillEnabled: commandCode.setCommandCodeSkillEnabled,
  deleteCommandCodeSkill: commandCode.deleteCommandCodeSkill,
  getCommandCodeSkillsDir: commandCode.getCommandCodeSkillsDir,
  // Taste（项目 .commandcode/taste + 全局 ~/.commandcode/taste）
  getCommandCodeTastePackages: commandCode.getCommandCodeTastePackages,
  getCommandCodeTasteSummary: commandCode.getCommandCodeTasteSummary,
  addCommandCodeTasteCategory: commandCode.addCommandCodeTasteCategory,
  deleteCommandCodeTasteCategory: commandCode.deleteCommandCodeTasteCategory,
  addCommandCodeTasteEntry: commandCode.addCommandCodeTasteEntry,
  updateCommandCodeTasteEntry: commandCode.updateCommandCodeTasteEntry,
  deleteCommandCodeTasteEntry: commandCode.deleteCommandCodeTasteEntry,
  initCommandCodeTaste: commandCode.initCommandCodeTaste,
  openCommandCodeTasteDir: commandCode.openCommandCodeTasteDir,
  // 项目发现（Taste 项目作用域下拉，来源 ~/.commandcode/projects/<slug> 的会话 cwd）
  listCommandCodeProjects: commandCode.listCommandCodeProjects,
  // 使用统计（~/.commandcode/projects/<slug>/<session>.jsonl）
  readCommandCodeUsage: commandCode.readCommandCodeUsage,
  readCommandCodeUsageFromHistory: commandCode.readCommandCodeUsageFromHistory,
  getCommandCodeProjectsDir: commandCode.getCommandCodeProjectsDir,
  // 目录 / 检测
  openCommandCodeDir: commandCode.openCommandCodeDir,
  openCommandCodeConfigFile: commandCode.openCommandCodeConfigFile,
  isCommandCodeInstalled: commandCode.isCommandCodeInstalled,

  // ==================== Hermes（~/.hermes/config.yaml，仅模型配置） ====================
  getHermesConfigPath: hermes.getHermesConfigPath,
  getHermesProviderList: hermes.getHermesProviderList,
  addHermesProvider: hermes.addHermesProvider,
  updateHermesProvider: hermes.updateHermesProvider,
  deleteHermesProvider: hermes.removeHermesProvider,
  getHermesDefaultModel: hermes.getHermesDefaultModel,
  setHermesDefaultModel: hermes.setHermesDefaultModel,
  openHermesDir: hermes.openHermesDir,
  openHermesConfigFile: hermes.openHermesConfigFile,
  isHermesInstalled: hermes.isHermesInstalled,
  HERMES_API_MODES: hermes.HERMES_API_MODES,

  // ==================== DSH（DeepSeek Harness：~/.dsh/profiles/<profile>/cordis.patch.yml，仅模型配置） ====================
  getDshProfileName: dsh.getDshProfileName,
  getDshPatchPath: dsh.getDshPatchPath,
  getDshCredentialsPath: dsh.getDshCredentialsPath,
  getDshConfig: dsh.getDshConfig,
  getDshOfficial: dsh.getDshOfficial,
  saveDshOfficial: dsh.saveDshOfficial,
  removeDshOfficial: dsh.removeDshOfficial,
  getDshProviderList: dsh.getDshProviderList,
  addDshProvider: dsh.addDshProvider,
  updateDshProvider: dsh.updateDshProvider,
  deleteDshProvider: dsh.deleteDshProvider,
  getDshDefaultModel: dsh.getDshDefaultModel,
  setDshDefaultModel: dsh.setDshDefaultModel,
  getDshCredential: dsh.getDshCredential,
  openDshDir: dsh.openDshDir,
  openDshConfigFile: dsh.openDshConfigFile,
  openDshCredentialsFile: dsh.openDshCredentialsFile,
  isDshInstalled: dsh.isDshInstalled,
  DSH_PROTOCOLS: dsh.DSH_PROTOCOLS,
  DSH_THINKING_FORMATS: dsh.DSH_THINKING_FORMATS,
  DSH_EFFORTS: dsh.DSH_EFFORTS,
  DSH_PI_EFFORTS: dsh.DSH_PI_EFFORTS,
  DSH_DEFAULT_MODELS: dsh.DSH_DEFAULT_MODELS,
  DSH_OFFICIAL_ROUTE: dsh.OFFICIAL_ROUTE,
  DSH_OFFICIAL_BASE_URL: dsh.OFFICIAL_DEFAULT_BASE_URL,

  // DSH 使用统计（解析 ~/.dsh/sessions 下的 zstd JSONL 会话日志）
  readDshUsage: dshUsage.readDshUsage,
  readDshUsageFromHistory: dshUsage.readDshUsageFromHistory,
  getDshSessionsRoot: dshUsage.getDshSessionsRoot,

  // 扩展字段枚举与键表（渲染层下拉选项/表单遍历用）
  KIMI_CAPABILITIES: kimi.KIMI_CAPABILITIES,
  KIMI_EFFORTS: kimi.KIMI_EFFORTS,
  MODEL_EXTRA_KEYS: kimi.MODEL_EXTRA_KEYS,
  // 检测各 agent 是否已有配置数据（本地文件 + DB，无网络，全部 try/catch）
  detectAgentsConfig() {
    const hasData = {
      claude: false,
      opencode: false,
      pi: false,
      omp: false,
      reasonix: false,
      codex: false,
      kimi: false,
      qoder: false,
      zcode: false,
      hermes: false,
      dsh: false,
      grok: false,
      cline: false,
      commandcode: false,
    };
    // claude：settings.json 有 managed env 字段，或 DB 有已存配置
    try {
      const settings = readClaudeSettings();
      if (settings && settings.env) {
        hasData.claude = Object.keys(settings.env).some(
          (k) => k.startsWith("ANTHROPIC_") || k.startsWith("CLAUDE_CODE_"),
        );
      }
      if (!hasData.claude) {
        hasData.claude = db
          .allDocs()
          .some((d) => d._id.startsWith("ccconfig_config_"));
      }
    } catch (e) {
      /* ignore */
    }
    // opencode：provider / plugin / mcp 任一有内容
    try {
      const oc = readOpencodeConfig();
      hasData.opencode = !!(
        oc &&
        (Object.keys(oc.provider || {}).length > 0 ||
          (oc.plugin || []).length > 0 ||
          Object.keys(oc.mcp || {}).length > 0)
      );
    } catch (e) {
      /* ignore */
    }
    // pi：models.json 有供应商
    try {
      const models = pi.readPiModels();
      hasData.pi = !!(models && Object.keys(models.providers || {}).length > 0);
    } catch (e) {
      /* ignore */
    }
    // omp：modelRoles 或 models.yml 有内容
    try {
      const roles = omp.readOmpModelRoles();
      const models = omp.readOmpModels();
      hasData.omp = !!(
        Object.keys(roles || {}).length > 0 ||
        Object.keys((models && models.providers) || {}).length > 0
      );
    } catch (e) {
      /* ignore */
    }
    // reasonix：config.toml 有 providers
    try {
      const cfg = reasonix.readReasonixConfig();
      hasData.reasonix = !!((cfg && cfg.providers) || []).length;
    } catch (e) {
      /* ignore */
    }
    // codex：config.toml 有 model_providers 或顶层 model/model_provider
    try {
      const cfg = codex.readCodexConfig();
      hasData.codex = !!(
        (cfg && cfg.model_providers && Object.keys(cfg.model_providers).length > 0) ||
        (cfg && (cfg.model || cfg.model_provider))
      );
    } catch (e) {
      /* ignore */
    }
    // kimi：config.toml 有 providers 或 models
    try {
      const cfg = kimi.readKimiConfig();
      hasData.kimi = !!(
        cfg &&
        (Object.keys(cfg.providers || {}).length > 0 ||
          Object.keys(cfg.models || {}).length > 0)
      );
    } catch (e) {
      /* ignore */
    }
    // qoder：任一 settings.json 有自定义 providers
    try {
      hasData.qoder = qoder.hasQoderProviders();
    } catch (e) {
      /* ignore */
    }
    // zcode：provider_config.json 有自定义供应商
    try {
      hasData.zcode = zcode.hasZcodeProviders();
    } catch (e) {
      /* ignore */
    }
    // hermes：config.yaml 有自定义供应商（含 Hermes 托管 providers 节）
    try {
      hasData.hermes = hermes.hasHermesProviders();
    } catch (e) {
      /* ignore */
    }
    // dsh：cordis.patch.yml 有受管模型路由条目（官方 / 第三方 / 默认模型）
    try {
      hasData.dsh = dsh.hasDshConfig();
    } catch (e) {
      /* ignore */
    }
    // grok：config.toml 有 [model.*] / [model_providers.*] / [mcp_servers.*]
    try {
      hasData.grok = grok.hasGrokConfig();
    } catch (e) {
      /* ignore */
    }
    // cline：providers.json 有供应商，或 cline_mcp_settings.json 有 MCP 服务器
    try {
      hasData.cline = cline.hasClineConfig();
    } catch (e) {
      /* ignore */
    }
    // commandcode：providers.json 有自定义供应商（原生账号登录不算「已配置」）
    try {
      hasData.commandcode = commandCode.hasCommandCodeConfig();
    } catch (e) {
      /* ignore */
    }
    return hasData;
  },

  // ==================== Agent 安装状态 / CLI 版本（设置 → Agent 显示） ====================
  getAgentInstallInfo: agentInfo.getAgentInstallInfo,

  // ==================== 订阅用量（读本机浏览器登录态查第三方套餐用量） ====================
  getSubscriptionProviders: subscriptions.getProviders,
  getSubscriptionConsent: subscriptions.getSubscriptionConsent,
  setSubscriptionConsent: subscriptions.setSubscriptionConsent,
  getSubscriptions: subscriptions.getSubscriptions,
  addSubscription: subscriptions.addSubscription,
  updateSubscription: subscriptions.updateSubscription,
  deleteSubscription: subscriptions.deleteSubscription,
  refreshSubscription: subscriptions.refreshSubscription,
  refreshSubscriptions: subscriptions.refreshAll,
  reloginSubscription: subscriptions.reloginSubscription,
  captureSubscriptionCookie: subscriptions.captureCookie,
  // 浏览器清单之外的兜底：让用户手选浏览器数据目录（返回校验结果，UI 存进 cookieDirs）
  pickSubscriptionCookieDir: subscriptions.pickCookieDir,
  openSubscriptionLogin: subscriptions.openLogin,
  // 桌面版托盘菜单用：只读缓存快照（不联网），文案已在 sidecar 侧本地化
  getSubscriptionsTray: subscriptions.getSubscriptionsTray,
  // uTools 快捷面板：只在具备自定义窗口能力的宿主里注册入口。
  // 页面侧 onPluginEnter 也会覆盖 preload 的同名回调；页面收到快捷面板入口时
  // 通过这里直接转给 preload，保证两条注册路径都能拉起面板。
  handleQuickPanelEnter: (action) => {
    if (panelSupport.isSupported()) panel.handleEnter(action)
  },
};

// 静态允许清单是 window.services 的唯一对外边界：构建期检查会比对这里实际挂出的键。
try {
  const apiManifest = require("./services/api-manifest");
  const allowed = new Set(Object.values(apiManifest).flat());
  for (const key of Object.keys(window.services)) {
    if (!allowed.has(key)) delete window.services[key];
  }
} catch (e) {
  console.error("[services] API manifest 装载失败", e);
  throw e;
}

// ==================== 智能体启停指令同步：生命周期自愈 ====================
// 注意：uTools API 没有 onPluginReady 回调（误用会抛 TypeError 并中断后续注册，
// 导致同步链路整体失效）。preload 顶层代码在插件每次装载（启动）时执行，
// 等价于启动时机，直接重放同步；onPluginEnter 再覆盖每次进入。两者均幂等，
// 覆盖 uTools 重启 / 插件更新 / 开发者工具重新导入后静态指令（plugin.json
// features）回归的场景：停用的 agent 命令在插件装载/进入后即被移除。
const syncLifecycle = () => {
  // 必须最先跑：把旧命名（ccswitch）的文档 ID / 密文迁移完，后面所有读库才是新 ID
  try { dbMigrate.migrateLegacyData(); } catch (e) { console.error("[db-migrate] 迁移失败", e); }
  // 生效中的 Skill 场景在每次装载/进入时重新落实，防止外部安装/手动移动目录绕过白名单
  try { common.enforceActiveSkillScene(); } catch (e) { console.error("[skill-scene] 应用生效场景失败", e); }
  try { commands.initFromDb(); } catch (e) { console.error("[commands] 启停指令同步失败", e); }
  try { autoroute.startAutoRouteIfEnabled(); } catch (e) { console.error("[autoroute] 网关自启失败", e); }
  // uTools 版：可移植文档双写 utools.db，并在云端拉取完成后与本地库对账。
  // 桌面 sidecar 没有 uTools DB，start 内部会直接返回 false。
  try {
    utoolsSync.start({
      cloudPending: !!(utoolsImportResult && utoolsImportResult.cloudPending),
      reimport: () => require("./services/db-import").importUtoolsData(true),
    });
  } catch (e) {
    console.error("[utools-sync] 启动失败", e);
  }
};
if (panelSupport.isSupported()) {
  panel.init();
} else {
  // 桌面 sidecar 与旧 uTools 宿主没有自定义窗口能力，移除可能残留的动态指令。
  try { window.utools.removeFeature(panel.PANEL_CODE); } catch (e) { /* ignore */ }
}
syncLifecycle();
// uTools 的 onPluginEnter 是单回调槽位（后注册覆盖先注册），快捷面板与生命周期
// 自愈必须共用这一个回调，否则后注册的 syncLifecycle 会把面板入口顶掉。
window.utools.onPluginEnter((action) => {
  if (panelSupport.isSupported()) {
    try { panel.handleEnter(action); } catch (e) { console.error("[quick-panel] 处理入口失败", e); }
  }
  syncLifecycle();
});
