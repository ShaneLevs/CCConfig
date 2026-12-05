// 统计异步入口（渲染层调用）：把重统计放到 worker_threads 后台线程执行。
// - worker 文件随 preload 源码一起发布为 services/usage-worker.js；
// - 主线程预读 worker 需要的 DB 文档（各 agent 历史档 / Claude 热力图）作为种子传入，
//   worker 内 db.get 命中种子、db.put 收集写队列，任务结束后主线程重放真实写库；
// - 不支持 worker_threads 的 Electron/V8 宿主自动改用 Node 子进程跑同一 worker；
// - 后台进程超时 / 报错时只向调用方报错，绝不再回退到同步全量解析。统计页会
//   保留已经展示的历史数据，避免异常把 JSONL / SQLite / zstd 的解析压回 UI 主线程。
//
// 注意：主线程侧 window.utools 是真实环境；本模块只处理 agent usage 统计相关入口。

const db = require('./db')
const { createWorkerRunner: createRunner, resolveWorkerPath } = require('./worker-runner')

// 与 usage.js 的 AGENT_USAGE_IDS 保持一致：通用统计任务需要一次读取全部 agent 历史档
const AGENT_USAGE_IDS = [
  "claude",
  "opencode",
  "pi",
  "codex",
  "omp",
  "dsh",
  "zcode",
  "grok",
  "cline",
  "commandcode",
  "minimax",
  "kimi",
  "reasonix",
];

// worker 单任务超时：SQLite 子进程回退 + 大 JSONL 全量解析的最坏情况
const TASK_TIMEOUT_MS = 120_000;

let _worker = null;
let _seq = 0;
// taskId -> { resolve, reject, timer }
const _pending = new Map();

// worker 路径与「宿主不支持 worker_threads 时回退 Node 子进程」都抽到 worker-runner.js，
// 与订阅 Cookie 采集共用同一套宿主兼容逻辑（两边各自记住探测结果没有意义）。
const workerPath = () => resolveWorkerPath("usage-worker.js");

const ensureWorker = () => {
  if (_worker && !_worker.__dead) return _worker;
  const w = createRunner(workerPath(), {
    forceChild: process.env.CCCONFIG_USAGE_WORKER_TRANSPORT === "child",
    label: "usage",
  });
  w.__dead = false;
  w.__busy = false;
  w.on("message", (msg) => {
    const entry = _pending.get(msg.id);
    if (!entry) return;
    _pending.delete(msg.id);
    clearTimeout(entry.timer);
    w.__busy = false;
    _drain();
    if (msg.ok) {
      try {
        replayWrites(msg.pendingWrites || []);
      } catch (e) {
        console.error("[usage-async] 重放统计落库失败:", e);
      }
      entry.resolve(msg);
    } else {
      entry.reject(new Error(msg.error || "worker 统计失败"));
    }
  });
  w.on("error", (e) => {
    w.__dead = true;
    _worker = null;
    // 让挂起任务直接走回退
    for (const [, entry] of _pending) {
      clearTimeout(entry.timer);
      entry.reject(e);
    }
    _pending.clear();
  });
  w.on("exit", (code) => {
    w.__dead = true;
    if (_worker === w) _worker = null;
    // worker / 子进程退出后，排队消息已不可能送达；清掉队列，避免下一个
    // transport 误接收上一轮遗留任务。
    _queue.length = 0;
    for (const [, entry] of _pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error(`统计进程意外退出（code=${code}）`));
    }
    _pending.clear();
  });
  _worker = w;
  return w;
};

// 把 worker 写队列重放到真实 uTools DB（保留 _rev 防覆盖冲突）
const replayWrites = (docs) => {
  for (const doc of docs) {
    if (!doc || !doc._id) continue;
    try {
      const existing = db.get(doc._id);
      const payload = { ...doc };
      if (existing && existing._rev) payload._rev = existing._rev;
      db.put(payload);
    } catch (e) {
      console.error("[usage-async] 落库重放失败:", doc._id, e);
    }
  }
};

// 主线程按任务精确预读种子文档（历史档 / 热力图 / 缓存），worker 内 db.get 直接命中。
// 不能用 db.allDocs() 全库扫描再过滤：通用统计页一次会起 13 个任务，全库扫描会被放大 13 倍，
// 统计历史档越大阻塞越久（用户侧表现为点开统计页直接卡死）。每个 agent 只读自己那份文档。
const collectSeedDocs = (agent, nativeId) => {
  const ids = [];
  if (agent === "common") {
    for (const id of AGENT_USAGE_IDS) ids.push(`ccconfig_agent_usage_${id}_${nativeId}`);
  } else if (agent === "common-collect") {
    for (const id of AGENT_USAGE_IDS) ids.push(`ccconfig_agent_usage_${id}_${nativeId}`);
    ids.push(`ccconfig_heatmap_${nativeId}`, `ccconfig_usage_cache_${nativeId}`);
    ids.push(`ccconfig_dsh_usage_cache_${nativeId}`);
  } else {
    ids.push(`ccconfig_agent_usage_${agent}_${nativeId}`);
    if (agent === "claude") {
      ids.push(`ccconfig_heatmap_${nativeId}`, `ccconfig_usage_cache_${nativeId}`);
    } else if (agent === "dsh") {
      ids.push(`ccconfig_dsh_usage_cache_${nativeId}`);
    }
  }
  const seeds = {};
  for (const id of ids) {
    try {
      const doc = db.get(id);
      if (doc) seeds[id] = doc;
    } catch (e) {
      console.warn("[usage-async] 预读种子文档失败:", id, e);
    }
  }
  return seeds;
};

// 队列串行执行（单 worker 复用，避免并发线程叠加内存）
const _queue = [];
const _drain = () => {
  if (!_worker || _worker.__busy) return;
  const next = _queue.shift();
  if (!next) return;
  _worker.__busy = true;
  _worker.postMessage(next.msg);
};

// 返回 Promise<stats>；worker 失败直接 reject，由页面保留旧数据。
const runInWorker = (agent, force, options = {}) =>
  new Promise((resolve, reject) => {
    let w;
    try {
      w = ensureWorker();
    } catch (e) {
      reject(e);
      return;
    }
    const id = ++_seq;
    const timer = setTimeout(() => {
      _pending.delete(id);
      // 超时：终止当前 worker，下次任务重建
      try { w.terminate(); } catch { /* ignore */ }
      w.__dead = true;
      if (_worker === w) _worker = null;
      reject(new Error("worker 统计超时"));
    }, TASK_TIMEOUT_MS);
    _pending.set(id, { resolve, reject, timer });
    const nid = (() => {
      try { return db.getNativeId(); } catch { return "main"; }
    })();
    _queue.push({
      msg: {
        id,
        agent,
        force: !!force,
        includeStats: !!options.includeStats,
        seed: collectSeedDocs(agent, nid),
        home: (() => {
          try { return window.utools.getPath("home"); } catch { return "/"; }
        })(),
        nid,
      },
    });
    _drain();
  });

const runUsageTask = (agent, force, options) =>
  runInWorker(agent, force, options).catch((e) => {
    console.warn(`[usage-async] ${agent} 后台统计失败，保留已有数据:`, e.message);
    throw e;
  });

// 对外：与同步版本同参同返回，只是异步化
const readClaudeUsageAsync = (force) =>
  unwrapStats(() => runUsageTask("claude", force));

const readOpencodeUsageAsync = () =>
  unwrapStats(() => runUsageTask("opencode", false));

const readPiUsageAsync = () =>
  unwrapStats(() => runUsageTask("pi", false));

const readCodexUsageAsync = () =>
  unwrapStats(() => runUsageTask("codex", false));

// omp：会话 JSONL（含 gc 归档的 .jsonl.gz）解析走后台线程
const readOmpUsageAsync = () =>
  unwrapStats(() => runUsageTask("omp", false));

// Kimi Code：wire.jsonl 解析（只扫 usage.record 行）走后台线程
const readKimiUsageAsync = () =>
  unwrapStats(() => runUsageTask("kimi", false));

// MiniMax Code：会话 JSONL 解析走后台线程（同 Pi），不阻塞渲染层
const readMinimaxUsageAsync = () =>
  unwrapStats(() => runUsageTask("minimax", false));

// 快速路径：纯读落库历史重建统计（不解析源文件），供统计页进页面先展示；无历史返回 null
const readAgentUsageFromHistory = (agent) =>
  require("./usage").readAgentUsageFromHistory(agent);

// 通用统计页快速路径：合并 13 个 agent 的历史档也放到 worker，避免大对象构建阻塞渲染层
const readCommonUsageAsync = () =>
  unwrapStats(() => runUsageTask("common", false));

// 通用统计采集：13 个 agent 放进同一个 worker 任务串行执行，结果只回传轻量状态；
// includeStats=true 时顺带返回本轮采集后的合并统计，省掉页面再排一次全量读取。
// 独立的 readCommonUsageAsync 仍返回统计对象，保持既有 API 契约。
const collectCommonUsageAsync = async (force = false, includeStats = false) => {
  const msg = await runUsageTask("common-collect", force, { includeStats });
  if (includeStats) return { ...msg.stats, collected: msg.collected || {} };
  return msg.collected || {};
};

const unwrapStats = async (read) => (await read()).stats;

const readZcodeUsageAsync = () =>
  unwrapStats(() => runUsageTask("zcode", false));

const readDshUsageAsync = (force) =>
  unwrapStats(() => runUsageTask("dsh", force));

const readGrokUsageAsync = (force) =>
  unwrapStats(() => runUsageTask("grok", force));

const readClineUsageAsync = (force) =>
  unwrapStats(() => runUsageTask("cline", force));
const readCommandCodeUsageAsync = (force) =>
  unwrapStats(() => runUsageTask("commandcode", force));

// Reasonix：stats/<日期>.jsonl 逐请求结算行解析走后台线程
const readReasonixUsageAsync = () =>
  unwrapStats(() => runUsageTask("reasonix", false));

// 快速路径（单 agent 页）：纯读落库历史重建统计，不解析源文件
const readReasonixUsageFromHistory = () =>
  require("./reasonix-usage").readReasonixUsageFromHistory();

module.exports = {
  readClaudeUsageAsync,
  readOpencodeUsageAsync,
  readPiUsageAsync,
  readCodexUsageAsync,
  readOmpUsageAsync,
  readKimiUsageAsync,
  readMinimaxUsageAsync,
  readZcodeUsageAsync,
  readDshUsageAsync,
  readGrokUsageAsync,
  readClineUsageAsync,
  readCommandCodeUsageAsync,
  readReasonixUsageAsync,
  readReasonixUsageFromHistory,
  readAgentUsageFromHistory,
  readCommonUsageAsync,
  collectCommonUsageAsync,
};
