import { realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_CONFIG,
  MAX_JSON_FILE_BYTES,
  atomicWriteJson,
  cloneSafeSessions,
  normalizeConfig,
  pruneSessions,
  readJsonFileSafe,
  resolveEffectiveLanguage,
  resolvePluginDataDir,
  sanitizeConversationId,
  withSessionsLock,
} from '../lib/store.mjs';

const MAX_STDIN_BYTES = MAX_JSON_FILE_BYTES;
const STDIN_TIMEOUT_MS = 4000;
const FAST_STOP_WINDOW_MS = 3000;
const MAX_CONSECUTIVE_FAST_STOPS = 3;
const SUSTAINED_SPIN_WINDOW_MS = 60_000;
const MAX_STOPS_IN_WINDOW = 15;
const MAX_STOP_TIMESTAMPS = 16;

const HARD_STOP_REASONS = new Set([
  'USER_CANCELED',
  'TERMINAL_CUSTOM_HOOK',
  'ERROR',
  'MAX_TOKEN_BUDGET_EXCEEDED',
  'MAX_FORCED_INVOCATIONS',
  'TERMINAL_STEP_TYPE',
]);

const ALLOWED_CONTINUE_REASONS = new Set([
  'NO_TOOL_CALL',
  'MAX_INVOCATIONS',
]);

// Avoid `\b` so underscore-delimited enums like QUOTA_EXCEEDED, RESOURCE_EXHAUSTED,
// RATE_LIMIT_EXCEEDED, and HTTP_429 match reliably.
export const QUOTA_ERROR_RE = /(?:^|[^a-z0-9])(429|quota|rate[\s_-]?limit|limit[\s_-]?exceeded|exhausted|capacity|token[\s_-]?budget|insufficient|overloaded)(?:$|[^a-z0-9])|额度|配额|耗尽|限流/i;

const USER_CANCEL_RE = /^(?:\s*(?:\/stop_persistent|\/cancel(?:_persistent)?|\[stop_persistent\])(?:\s|$|[.!?。！])|\s*\/stop(?:\s+(?:the\s+)?(?:(?:∞\s*)?(?:persistent|infinity)|∞)(?:\s+mode)?)?\s*[.!?。！]?\s*$|\s*\/pause(?:\s+(?:the\s+)?(?:(?:∞\s*)?(?:persistent|infinity)|∞)(?:\s+mode)?)?\s*[.!?。！]?\s*$|\s*(?:please\s+)?(?:stop|cancel|disable|deactivate|pause|exit|turn\s+off|quit|end)\s+(?:the\s+)?(?:(?:∞\s*)?(?:persistent|infinity)|∞)(?:\s+mode)?\s*[.!?。！]?\s*$|\s*(?:请|帮我|麻烦)?\s*(?:停止|停掉|停下|退出|关闭|关掉|取消|结束|暂停)(?:当前)?(?:∞\s*)?持续(?:模式)?\s*[。！!.?]?\s*$|\s*(?:不要|别)(?:再)?(?:开启|继续|使用)?持续(?:模式)?(?:了)?\s*[。！!.?]?\s*$)/i;

export function isExplicitUserCancel(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  return USER_CANCEL_RE.test(text.trim());
}

export function hasRuntimeError(errorValue) {
  if (errorValue === null || errorValue === undefined || errorValue === false) return false;
  if (typeof errorValue === 'string') return errorValue.trim().length > 0;
  if (typeof errorValue === 'number') return Number.isFinite(errorValue) && errorValue !== 0;
  if (typeof errorValue === 'boolean') return errorValue;
  if (typeof errorValue === 'object') {
    if (Array.isArray(errorValue)) return errorValue.length > 0;
    return Object.keys(errorValue).length > 0;
  }
  return Boolean(errorValue);
}

function extractErrorText(errorValue) {
  if (typeof errorValue === 'string') return errorValue.trim();
  if (typeof errorValue === 'number' || typeof errorValue === 'boolean') return String(errorValue);
  if (errorValue && typeof errorValue === 'object') {
    const parts = [];
    for (const k of ['code', 'type', 'reason', 'error', 'message']) {
      const v = errorValue[k];
      if (typeof v === 'string' && v.trim()) parts.push(v.trim());
      else if (typeof v === 'number') parts.push(String(v));
    }
    if (parts.length > 0) return parts.join(' ');
    try {
      return JSON.stringify(errorValue).slice(0, 512);
    } catch {
      return '[object error]';
    }
  }
  return '';
}

function strategyFocus(strategy, lang) {
  if (lang === 'zh-CN') {
    if (strategy === 'strict-verify') {
      return '当前策略 [严格验证]：优先深挖真实 Bug、边界条件、并发/异常路径、安全漏洞与自动化测试缺口，直到全部验证通过。';
    }
    if (strategy === 'ui-polish') {
      return '当前策略 [界面打磨]：优先审查视觉层级、留白对齐、明暗主题对比度、微交互流畅度、无障碍键盘导航与窄屏适配。';
    }
    return '当前策略 [递归自迭代]：持续在功能完整性、代码健壮性、实测验证、性能/安全与体验细节之间选取最高杠杆改进点。';
  }
  if (strategy === 'strict-verify') {
    return 'Strategy [Strict Verify]: prioritize real bugs, edge cases, race/error paths, security gaps, and automated test coverage until checks pass cleanly.';
  }
  if (strategy === 'ui-polish') {
    return 'Strategy [UI Polish]: prioritize visual craft, spacing/alignment, light/dark contrast, micro-interactions, keyboard a11y, and responsive polish.';
  }
  return 'Strategy [Recursive Self-Iteration]: pick the highest-leverage concrete defect or improvement across correctness, verification, reliability, security, and craft.';
}

export function buildPreInvocationPrompt(lang, strategy = 'recursive') {
  if (lang === 'zh-CN') {
    return [
      '[Codex 持续模式 ∞ 已启用 · 最高原生思考档位]',
      '当前任务运行于持续自迭代状态（Persistent Mode ∞）：',
      '1. 严格执行接地气的递归闭环：审视当前交付与真实证据（测试/构建/界面/日志） → 定位最高价值的真实缺陷或短板 → 干净落地改动 → 重新实测验证 → 进入下一轮。',
      '2. 严禁在首版“看似可用”时过早收工，也严禁凑数制造无效改动；可按需派发全新无记忆子智能体做对抗式审查。',
      `3. ${strategyFocus(strategy, lang)}`,
      '4. 严格保持既有权限与安全边界：未经用户明确批准，不得扩大权限或执行不可逆的外部写操作（如 git push、删除用户数据、外发请求或计费操作）。',
    ].join('\n');
  }
  return [
    '[Codex Persistent Mode ∞ Active · Maximum Native Reasoning Effort]',
    'This task is running in continuous self-iteration mode (Persistent Mode ∞):',
    '1. Execute a grounded recursive loop: audit current deliverables against real evidence (tests/builds/UI/edge cases) -> identify the highest-leverage real defect or gap -> implement cleanly -> re-verify -> advance to the next round.',
    '2. Do NOT settle for a first working draft, and do NOT fabricate busywork. Optionally spawn a fresh memoryless reviewer subagent for adversarial inspection.',
    `3. ${strategyFocus(strategy, lang)}`,
    '4. Preserve existing permissions and safety boundaries: never widen permissions or perform irreversible external actions (git push, deleting user data, external sends, billing) without explicit user approval.',
  ].join('\n');
}

export function buildStopContinuationReason(roundNum, lang, { maxRounds = 0, strategy = 'recursive' } = {}) {
  const cap = Number.isInteger(maxRounds) && maxRounds > 0 ? maxRounds : 0;
  if (lang === 'zh-CN') {
    const label = cap > 0 ? `第 ${roundNum} / ${cap} 轮` : `第 ${roundNum} 轮`;
    return [
      `[持续模式 ∞ · 递归自我审视${label}]`,
      `未收到停止信号，继续自迭代闭环：核查真实证据 → 找出最具价值的真实缺陷/缺口 → 实施修复 → 复验通过。不要制造无效改动，也不要过早收工。`,
      strategyFocus(strategy, lang),
    ].join('\n');
  }
  const label = cap > 0 ? `Round #${roundNum} / ${cap}` : `Round #${roundNum}`;
  return [
    `[Persistent Mode ∞ · Recursive Self-Audit ${label}]`,
    'Persistent Mode remains active. Continue the grounded loop: audit real evidence -> fix the highest-leverage concrete defect or gap -> re-verify. Do not stall prematurely or invent busywork.',
    strategyFocus(strategy, lang),
  ].join('\n');
}

function normalizeStopTimestamps(raw, now) {
  if (!Array.isArray(raw)) return [];
  const cutoff = now - SUSTAINED_SPIN_WINDOW_MS;
  return raw
    .filter(t => typeof t === 'number' && Number.isFinite(t) && t >= cutoff && t <= now + 5000)
    .slice(-MAX_STOP_TIMESTAMPS);
}

/**
 * Pure decision function for Antigravity official plugin hooks (`PreInvocation` and `Stop`).
 * Never throws; returns `{ output, nextSessions, mutated, convId }`.
 */
export function evaluateHookEvent(input, { config, sessions = {}, lang = 'en', now = Date.now() } = {}) {
  const empty = { output: {}, nextSessions: sessions, mutated: false, convId: '' };
  if (!input || typeof input !== 'object') return empty;

  const cfg = normalizeConfig(config, DEFAULT_CONFIG, { replaceModelEfforts: true });
  if (!cfg.enabled || !cfg.enablePersistentMode || !cfg.persistentMode) {
    return empty;
  }

  const eventName = String(input.hookEventName || '');
  const rawConv = typeof input.conversationId === 'string' && input.conversationId.trim()
    ? input.conversationId
    : 'default';
  const convId = sanitizeConversationId(rawConv);
  if (!convId) return empty;

  const rootConvId = sanitizeConversationId(input.rootConversationId);

  // Never hijack or trap subagents — Persistent Mode applies strictly to the top-level conversation
  if (rootConvId && rootConvId !== convId) {
    return empty;
  }

  const activationId = cfg.persistentActivatedAt > 0 ? cfg.persistentActivatedAt : 1;
  const nextSessions = cloneSafeSessions(sessions);
  const prevState = Object.hasOwn(nextSessions, convId) && nextSessions[convId] && typeof nextSessions[convId] === 'object'
    ? { ...nextSessions[convId] }
    : {};

  // Reset per-conversation round/cancel state if Persistent Mode was newly re-armed,
  // while preserving `injected` so PreInvocation never bloats a conversation with duplicates.
  const rearmed = prevState.activationId !== activationId;
  const state = !rearmed
    ? prevState
    : {
        activationId,
        injected: Boolean(prevState.injected),
        cancelled: false,
        paused: false,
        rounds: 0,
        startedAt: new Date(now).toISOString(),
        lastRoundAt: null,
        lastRoundMs: 0,
        consecutiveFastStops: 0,
        stopTimestamps: [],
        lastStopReason: null,
        haltedReason: null,
        updatedAtMs: now,
      };

  const haltSession = (reason, { cancel = false } = {}) => {
    if (cancel) state.cancelled = true;
    state.lastStopReason = reason;
    state.haltedReason = reason;
    state.updatedAtMs = now;
    nextSessions[convId] = state;
    return { output: {}, nextSessions: pruneSessions(nextSessions), mutated: true, convId };
  };

  const userInput = typeof input.lastUserInput === 'string' ? input.lastUserInput : '';
  if (isExplicitUserCancel(userInput)) {
    return haltSession('user_cancel', { cancel: true });
  }

  if (state.cancelled || state.paused) {
    return empty;
  }

  if (eventName === 'PreInvocation') {
    if (state.injected) {
      if (rearmed) {
        state.updatedAtMs = now;
        nextSessions[convId] = state;
        return { output: {}, nextSessions: pruneSessions(nextSessions), mutated: true, convId };
      }
      return empty;
    }
    state.injected = true;
    if (!state.startedAt) state.startedAt = new Date(now).toISOString();
    state.updatedAtMs = now;
    nextSessions[convId] = state;
    return {
      output: {
        injectSteps: [
          {
            systemMessage: {
              systemMessage: buildPreInvocationPrompt(lang, cfg.persistentStrategy),
              metadata: {
                source: 'agy-powertools-mods-codex-effort-slider',
                mode: 'persistent',
                strategy: cfg.persistentStrategy,
              },
            },
          },
        ],
      },
      nextSessions: pruneSessions(nextSessions),
      mutated: true,
      convId,
    };
  }

  if (eventName === 'Stop') {
    // Let active background tasks or subagents complete naturally
    if (input.fullyIdle === false) return empty;

    const termReason = String(input.terminationReason || '').trim();
    const errText = extractErrorText(input.error);

    if (QUOTA_ERROR_RE.test(termReason) || QUOTA_ERROR_RE.test(errText)) {
      return haltSession('quota_exhausted');
    }

    if (hasRuntimeError(input.error)) {
      return haltSession('runtime_error');
    }

    if (HARD_STOP_REASONS.has(termReason)) {
      return haltSession(`hard_stop:${termReason}`);
    }

    // Explicit allowlist: fail closed when terminationReason is missing or unrecognized
    if (!ALLOWED_CONTINUE_REASONS.has(termReason)) {
      return haltSession(termReason ? `unknown_reason:${termReason.slice(0, 48)}` : 'missing_reason');
    }

    if (cfg.persistentMaxRounds > 0 && Number(state.rounds || 0) >= cfg.persistentMaxRounds) {
      return haltSession('max_rounds');
    }

    // Rapid-spin circuit breaker: stop gracefully if model repeatedly stops in <3s intervals
    const prevLastRoundMs = Number(state.lastRoundMs || 0);
    const isFastStop = prevLastRoundMs > 0 && (now - prevLastRoundMs) < FAST_STOP_WINDOW_MS;
    const nextFastStops = isFastStop ? (Number(state.consecutiveFastStops || 0) + 1) : 0;
    if (nextFastStops >= MAX_CONSECUTIVE_FAST_STOPS) {
      state.consecutiveFastStops = nextFastStops;
      state.lastRoundMs = now;
      return haltSession('rapid_spin');
    }

    // Sustained slow-loop breaker: halt if >= MAX_STOPS_IN_WINDOW stops occur within 60s
    const recentStops = normalizeStopTimestamps(state.stopTimestamps, now);
    if (recentStops.length >= MAX_STOPS_IN_WINDOW) {
      state.stopTimestamps = recentStops;
      state.lastRoundMs = now;
      return haltSession('sustained_spin');
    }

    recentStops.push(now);
    state.rounds = Number(state.rounds || 0) + 1;
    if (!state.startedAt) state.startedAt = new Date(now).toISOString();
    state.lastRoundAt = new Date(now).toISOString();
    state.lastRoundMs = now;
    state.consecutiveFastStops = nextFastStops;
    state.stopTimestamps = recentStops.slice(-MAX_STOP_TIMESTAMPS);
    state.lastStopReason = 'continuing';
    state.haltedReason = null;
    state.updatedAtMs = now;
    nextSessions[convId] = state;

    return {
      output: {
        decision: 'continue',
        reason: buildStopContinuationReason(state.rounds, lang, {
          maxRounds: cfg.persistentMaxRounds,
          strategy: cfg.persistentStrategy,
        }),
      },
      nextSessions: pruneSessions(nextSessions),
      mutated: true,
      convId,
    };
  }

  return empty;
}

function readSessionsMap(sessionsPath) {
  const res = readJsonFileSafe(sessionsPath);
  const raw = (res.ok && res.value && typeof res.value.sessions === 'object' && !Array.isArray(res.value.sessions))
    ? res.value.sessions
    : {};
  return cloneSafeSessions(raw);
}

function readStdinText() {
  return new Promise(resolvePromise => {
    const chunks = [];
    let total = 0;
    let done = false;
    const timer = setTimeout(() => {
      finish(null);
      try { process.stdin.pause(); } catch {}
      try { process.stdin.destroy(); } catch {}
      try { process.stdin.unref?.(); } catch {}
    }, STDIN_TIMEOUT_MS);
    timer.unref?.();

    const finish = val => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolvePromise(val);
    };
    process.stdin.on('data', chunk => {
      if (done) return;
      total += chunk.length;
      if (total > MAX_STDIN_BYTES) {
        finish(null);
        try { process.stdin.pause(); } catch {}
        try { process.stdin.destroy(); } catch {}
        try { process.stdin.unref?.(); } catch {}
        return;
      }
      chunks.push(chunk);
    });
    process.stdin.on('end', () => finish(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', () => finish(null));
  });
}

async function runCli() {
  try {
    const rawText = await readStdinText();
    if (rawText === null) {
      process.stdout.write('{}\n');
      return;
    }
    const rawIn = rawText.trim();
    if (!rawIn) {
      process.stdout.write('{}\n');
      return;
    }
    const input = JSON.parse(rawIn);
    const dataDir = resolvePluginDataDir({ env: process.env });
    const configPath = join(dataDir, 'settings.json');
    const sessionsPath = join(dataDir, 'persistent-sessions.json');

    const cfgRes = readJsonFileSafe(configPath);
    const rawCfg = cfgRes.ok ? cfgRes.value : null;
    // Passive read: synthesizeActivationId stays false so missing/0 resolves deterministically to 1
    const config = normalizeConfig(rawCfg, DEFAULT_CONFIG, { replaceModelEfforts: true });
    if (!config.enabled || !config.enablePersistentMode || !config.persistentMode) {
      process.stdout.write('{}\n');
      return;
    }

    const lang = resolveEffectiveLanguage(config.language, undefined, process.env);

    const output = await withSessionsLock(sessionsPath, acquired => {
      if (!acquired) return {};
      const freshSessions = readSessionsMap(sessionsPath);
      const { output: hookOut, nextSessions, mutated, convId } = evaluateHookEvent(input, {
        config,
        sessions: freshSessions,
        lang,
        now: Date.now(),
      });

      if (mutated && convId && Object.hasOwn(nextSessions, convId)) {
        try {
          const merged = readSessionsMap(sessionsPath);
          merged[convId] = nextSessions[convId];
          atomicWriteJson(sessionsPath, {
            v: 1,
            sessions: pruneSessions(merged),
            updatedAt: new Date().toISOString(),
          });
        } catch {
          // Non-fatal state persistence failure: still honor hook output
        }
      }
      return hookOut;
    });

    process.stdout.write(`${JSON.stringify(output)}\n`);
  } catch {
    // Always fail open with exit 0 and empty JSON so Antigravity is never disrupted
    process.stdout.write('{}\n');
  }
}

export function isExecutedDirectly(argv1 = process.argv[1], metaUrl = import.meta.url, platform = process.platform) {
  if (!argv1) return false;
  try {
    const selfPath = realpathSync(fileURLToPath(metaUrl));
    const argPath = realpathSync(resolve(argv1));
    return platform === 'win32'
      ? selfPath.toLowerCase() === argPath.toLowerCase()
      : selfPath === argPath;
  } catch {
    const a = metaUrl;
    const b = pathToFileURL(resolve(argv1)).href;
    return platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
}

if (isExecutedDirectly()) {
  void runCli();
}
