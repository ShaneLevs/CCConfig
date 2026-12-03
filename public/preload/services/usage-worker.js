// 用量统计后台线程（worker_threads）：把 JSONL / SQLite / zstd 的重解析挪出渲染进程，
// 避免 preload 同步计算阻塞 UI。经 usage-async.js 的 readUsageAsync 调用。
//
// 工作方式：
//   主线程 postMessage({ agent, force, nativeId, home, seedDocs })；
//   worker 侧先装一个最小 window.utools stub（现有统计模块顶层就依赖它），
//   再 require 对应统计模块执行同步函数：
//     - db.get(seedDocs) 返回主线程预读的真实文档（历史档/缓存命中判断依赖它）；
//     - db.put 收进写队列（热力图历史 / usage 缓存 / agent usage 落库），随结果带回主线程重放；
//     - db.get 其它键返回 null（= 缓存未命中，走全量解析，符合后台重算预期）；
//   完成后 postMessage({ ok, stats | collected, pendingWrites })。
//   失败时 postMessage({ ok: false, error })，主线程保留已有数据，不做同步回退。
//
// 注意：worker 里没有 uTools，window.utools.db 只有 stub；除了写队列重放外，
// worker 不做任何真实 IO 之外的副作用（shellOpenPath 等函数统计路径不会调用）。

const { parentPort } = require("node:worker_threads");

// 正常走 worker_threads；uTools 等裁剪了 V8 worker 平台的宿主会由 usage-async
// 改用 Electron Node 子进程 fork 本文件，此时 parentPort 为空，改走 process IPC。
const childProcessIpc = !parentPort && typeof process.send === "function";
if (!parentPort && !childProcessIpc) {
  throw new Error("统计 worker 缺少可用的 IPC 通道");
}
const sendMessage = (message) => {
  if (parentPort) parentPort.postMessage(message);
  else process.send(message);
};

// 每次任务独立的 stub 环境（worker 生命周期内可能连续处理多个任务）
let installed = false;
let pendingWrites = [];
let seedDocs = {};
let taskDocs = new Map();
let nativeId = "worker";

const installUtoolsStub = () => {
  if (installed) return;
  installed = true;

  const docIdOf = (doc) => (doc && doc._id) || null;

  // worker 里没有 window 全局：先显式挂到 globalThis 再赋属性
  // （window 未声明时直接写 window.utools 会 ReferenceError）
  globalThis.window = globalThis.window || {};
  window.utools = {
    getPath: (name) => {
      // 统计路径只用 'home'；stub 直接返回主线程传来的 HOME
      if (name === "home") return global.__CCCONFIG_HOME__ || "/";
      return "/";
    },
    getNativeId: () => nativeId,
    shellOpenPath: () => {},
    copyText: () => {},
    showNotification: () => {},
    db: {
      get: (id) => {
        if (taskDocs.has(id)) return taskDocs.get(id);
        return id in seedDocs ? seedDocs[id] : null;
      },
      put: (doc) => {
        const id = docIdOf(doc);
        if (id) {
          taskDocs.set(id, doc);
          pendingWrites.push(doc);
        }
        return { ok: true, id };
      },
      remove: (idOrDoc) => {
        const id = String(idOrDoc && typeof idOrDoc === "object" ? idOrDoc._id : idOrDoc || "");
        if (id) taskDocs.delete(id);
        return { ok: true, id };
      },
      allDocs: (prefix) => ({
        docs: Array.from(new Map([...Object.entries(seedDocs), ...taskDocs]).values())
          .filter((doc) => !prefix || String(doc?._id || "").startsWith(prefix)),
      }),
    },
  };
};

const RUNNERS = {
  claude: (force) => require("./claude-usage").readClaudeUsage(force),
  opencode: () => require("./opencode").readOpencodeUsage(),
  pi: () => require("./pi").readPiUsage(),
  codex: () => require("./codex").readCodexUsage(),
  omp: () => require("./omp-usage").readOmpUsage(),
  kimi: () => require("./kimi-usage").readKimiUsage(),
  minimax: () => require("./minimax").readMinimaxUsage(),
  zcode: () => require("./zcode").readZcodeUsage(),
  dsh: (force) => require("./dsh-usage").readDshUsage(force),
  grok: (force) => require("./grok").readGrokUsage(force),
  cline: (force) => require("./cline").readClineUsage(force),
  commandcode: (force) => require("./command-code").readCommandCodeUsage(force),
  reasonix: () => require("./reasonix-usage").readReasonixUsage(),
  // 通用统计页快速路径：只读主线程预读的 13 个 agent 历史档，不解析任何源文件
  common: () => require("./usage").readAllAgentUsage(),
};

// 通用统计采集：在一个 worker 任务内串行跑 13 个 agent。返回给主线程的默认只有
// 每个 agent 是否有数据；页面要合并结果时再附带一次 readAllAgentUsage 的结果。
const collectCommon = (force, includeStats) => {
  const collected = {};
  const collectors = [
    ["claude", () => require("./claude-usage").readClaudeUsage(force)],
    ["opencode", () => require("./opencode").readOpencodeUsage()],
    ["pi", () => require("./pi").readPiUsage()],
    ["codex", () => require("./codex").readCodexUsage()],
    ["omp", () => require("./omp-usage").readOmpUsage()],
    ["kimi", () => require("./kimi-usage").readKimiUsage()],
    ["minimax", () => require("./minimax").readMinimaxUsage()],
    ["dsh", () => require("./dsh-usage").readDshUsage(force)],
    ["zcode", () => require("./zcode").readZcodeUsage()],
    ["grok", () => require("./grok").readGrokUsage(force)],
    ["cline", () => require("./cline").readClineUsage(force)],
    ["commandcode", () => require("./command-code").readCommandCodeUsage(force)],
    ["reasonix", () => require("./reasonix-usage").readReasonixUsage()],
  ];
  for (const [key, collect] of collectors) {
    try {
      collect();
      // 采集结果可能是“本次无新增、已从历史回放”的空骨架；是否有数据要以本次任务的
      // 内存 stub DB（种子 + 本轮写队列）和历史档为准。
      const stored = window.utools.db.get(`ccconfig_agent_usage_${key}_${nativeId}`);
      collected[key] = Object.values(stored?.days || {}).some((day) => (day?.tokens || 0) > 0);
    } catch (e) {
      console.warn(`[common usage] ${key} 采集失败:`, e);
      collected[key] = false;
    }
  }
  return includeStats
    ? { collected, ...require("./usage").readAllAgentUsage() }
    : { collected };
};

const handleMessage = (msg) => {
  const { id, agent, force, includeStats, seed, home, nid } = msg || {};
  pendingWrites = [];
  seedDocs = seed || {};
  // 写入先留在 worker 内供同一轮后续读取；主线程收到 pendingWrites 后会重放到真实 DB。
  // 新一轮任务用主线程最新种子覆盖，避免连续刷新时读到已过期的任务写队列。
  taskDocs = new Map();
  nativeId = nid || "worker";
  global.__CCCONFIG_HOME__ = home;

  try {
    installUtoolsStub();
    let payload;
    if (agent === "common-collect") {
      const result = collectCommon(!!force, !!includeStats);
      payload = {
        collected: result.collected,
        stats: includeStats
          ? {
              summary: result.summary,
              modelStats: result.modelStats,
              contributions: result.contributions,
              agents: result.agents,
            }
          : undefined,
      };
    } else {
      const run = RUNNERS[agent];
      if (!run) throw new Error(`未知统计 agent: ${agent}`);
      const stats = run(!!force);
      // 结构化克隆前剥掉不可克隆的内容（函数 / Set / Map 等）
      payload = {
        stats: JSON.parse(
          JSON.stringify({
            summary: stats?.summary,
            modelStats: stats?.modelStats,
            contributions: stats?.contributions,
          }),
        ),
      };
    }
    sendMessage({ id, ok: true, agent, ...payload, pendingWrites });
  } catch (e) {
    sendMessage({
      id,
      ok: false,
      agent,
      error: (e && e.message) || String(e),
      pendingWrites,
    });
  }
};

if (parentPort) parentPort.on("message", handleMessage);
else {
  process.on("message", handleMessage);
  process.on("disconnect", () => process.exit(0));
}
