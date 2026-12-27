import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_CONFIG,
  atomicWriteJson,
  normalizeConfig,
  resolveEffectiveLanguage,
  resolvePluginDataDir,
} from '../lib/store.mjs';

const MAX_STDIN_BYTES = 512 * 1024;
const MAX_TRACKED_SESSIONS = 50;
const FAST_STOP_WINDOW_MS = 3000;
const MAX_CONSECUTIVE_FAST_STOPS = 3;
const STALE_LOCK_MS = 15_000;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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

const QUOTA_ERROR_RE = /\b(429|quota|rate[\s_-]?limit|limit[\s_-]?exceeded|exhausted|capacity|token[\s_-]?budget|insufficient|overloaded)\b|额度|配额|耗尽|限流/i;

const USER_CANCEL_RE = /^(?:\s*(?:\/stop|\/cancel|\[stop_persistent\])(?:\s|$|[.!?])|\s*(?:please\s+)?(?:stop|cancel|disable|exit|turn\s+off|quit|end)\s+(?:the\s+)?persistent(?:\s+mode)?\s*[.!?]?\s*$|\s*(?:请|帮我|麻烦)?\s*(?:停止|退出|关闭|取消|结束)(?:当前)?持续(?:模式)?\s*[。！!.?]?\s*$)/i;

export function isExplicitUserCancel(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  return USER_CANCEL_RE.test(text.trim());
}

export function hasRuntimeError(errorText) {
  return typeof errorText === 'string' && errorText.trim().length > 0;
}

export function buildPreInvocationPrompt(lang) {
  if (lang === 'zh-CN') {
    return [
      '[Codex 持续模式 ∞ 已启用 · 最高原生思考档位]',
      '当前任务运行于 Codex 风格持续模式（Persistent Mode ∞）：',
      '1. 严禁在首版“看似可用”时过早收工；在 5 小时额度耗尽或用户主动停止/关闭持续模式前，持续进行自我审视、实测验证与递归打磨。',
      '2. 每轮迭代都必须基于真实证据（实测输出、边界用例、视觉/交互核查、自动化测试、性能与安全审查）定位具体短板并落地高价值改进，可按需调用全新无记忆子智能体做对抗式审核。',
      '3. 严格保持既有权限与安全边界不变：未经用户明确批准，不得扩大权限或执行不可逆的外部写操作（如 git push、删除用户数据、外发请求或计费操作）。',
    ].join('\n');
  }
  return [
    '[Codex Persistent Mode ∞ Active · Maximum Native Reasoning Effort]',
    'This task is running in Codex-style Persistent Mode (∞):',
    '1. Do NOT settle for a first working draft. Keep self-auditing, verifying against real outputs, and recursively improving the deliverables until the 5-hour quota is exhausted or the user explicitly stops/disables Persistent Mode.',
    '2. On each cycle, inspect deliverables with adversarial rigor (edge cases, tests, visual/UX polish, reliability, security, code quality), optionally delegating fresh memoryless critic subagents, and fix every concrete defect found.',
    '3. Keep existing permissions and safety boundaries unchanged: never widen permissions or perform irreversible external actions (git push, deleting user data, external sends, billing) without explicit user approval.',
  ].join('\n');
}

export function buildStopContinuationReason(roundNum, lang) {
  if (lang === 'zh-CN') {
    return [
      `[持续模式 ∞ · 递归自我审视第 ${roundNum} 轮]`,
      '持续模式仍处于开启状态，请勿结束任务。请重新对照用户的原始目标与当前交付物，以全新对抗式视角继续自我改进：',
      '1. 核对真实证据：重新运行构建/测试/界面检查，确认没有任何未验证的假设或潜在回归；',
      '2. 深挖薄弱环节：查找边界条件、遗漏细节、交互/视觉粗糙点、代码隐患或安全/兼容性缺口（必要时派发不带历史记忆的独立审查子智能体）；',
      '3. 实施实质性高价值优化并再次验证，直到 5 小时额度耗尽或用户手动停止/关闭持续模式；',
      '4. 保持原有权限与防侵入红线，未经明确许可不执行破坏性或外部不可逆操作。',
    ].join('\n');
  }
  return [
    `[Persistent Mode ∞ · Recursive Self-Audit Round #${roundNum}]`,
    'Persistent Mode is still active. Do NOT conclude yet. Re-examine the user\'s original goal and current deliverables with fresh adversarial rigor:',
    '1. Verify with concrete evidence: run real tests, builds, or live checks instead of assuming anything works;',
    '2. Hunt for concrete weaknesses: edge cases, missing details, UX/visual rough spots, security or compatibility gaps (consider spawning a fresh memoryless reviewer subagent);',
    '3. Implement high-value refinements and re-verify every change until the 5-hour quota is exhausted or the user stops/disables Persistent Mode;',
    '4. Preserve existing permissions and safety boundaries; never perform destructive or irreversible external actions without explicit approval.',
  ].join('\n');
}

function cloneSafeSessions(sessionsObj) {
  const out = Object.create(null);
  if (!sessionsObj || typeof sessionsObj !== 'object' || Array.isArray(sessionsObj)) return out;
  for (const k of Object.keys(sessionsObj)) {
    if (!Object.hasOwn(sessionsObj, k) || FORBIDDEN_KEYS.has(k)) continue;
    const val = sessionsObj[k];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      out[k] = { ...val };
    }
  }
  return out;
}

function pruneSessions(sessionsObj) {
  const safe = cloneSafeSessions(sessionsObj);
  const keys = Object.keys(safe);
  if (keys.length <= MAX_TRACKED_SESSIONS) return safe;
  keys.sort((a, b) => Number(safe[b]?.updatedAtMs || 0) - Number(safe[a]?.updatedAtMs || 0));
  const kept = Object.create(null);
  for (let i = 0; i < MAX_TRACKED_SESSIONS; i += 1) {
    kept[keys[i]] = safe[keys[i]];
  }
  return kept;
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
  const convId = typeof input.conversationId === 'string' && input.conversationId.trim()
    ? input.conversationId.trim().slice(0, 128)
    : 'default';
  if (FORBIDDEN_KEYS.has(convId)) return empty;

  const rootConvId = typeof input.rootConversationId === 'string' && input.rootConversationId.trim()
    ? input.rootConversationId.trim().slice(0, 128)
    : '';

  // Never hijack or trap subagents — Persistent Mode applies strictly to the top-level conversation
  if (rootConvId && rootConvId !== convId) {
    return empty;
  }

  const activationId = cfg.persistentActivatedAt || 1;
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
        rounds: 0,
        lastRoundAt: null,
        lastRoundMs: 0,
        consecutiveFastStops: 0,
        updatedAtMs: now,
      };

  const userInput = typeof input.lastUserInput === 'string' ? input.lastUserInput : '';
  if (isExplicitUserCancel(userInput)) {
    state.cancelled = true;
    state.updatedAtMs = now;
    nextSessions[convId] = state;
    return { output: {}, nextSessions: pruneSessions(nextSessions), mutated: true, convId };
  }

  if (state.cancelled) {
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
    state.updatedAtMs = now;
    nextSessions[convId] = state;
    return {
      output: {
        injectSteps: [
          {
            systemMessage: {
              systemMessage: buildPreInvocationPrompt(lang),
              metadata: {
                source: 'agy-powertools-mods-codex-effort-slider',
                mode: 'persistent',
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
    if (HARD_STOP_REASONS.has(termReason)) return empty;

    const errStr = typeof input.error === 'string' ? input.error.trim() : '';
    if (hasRuntimeError(errStr) || QUOTA_ERROR_RE.test(termReason)) return empty;

    // Explicit allowlist: fail closed when terminationReason is missing or unrecognized
    if (!ALLOWED_CONTINUE_REASONS.has(termReason)) {
      return empty;
    }

    if (cfg.persistentMaxRounds > 0 && state.rounds >= cfg.persistentMaxRounds) {
      return empty;
    }

    // Rapid-spin circuit breaker: stop gracefully if model repeatedly stops in <3s intervals
    const prevLastRoundMs = Number(state.lastRoundMs || 0);
    const isFastStop = prevLastRoundMs > 0 && (now - prevLastRoundMs) < FAST_STOP_WINDOW_MS;
    const nextFastStops = isFastStop ? (Number(state.consecutiveFastStops || 0) + 1) : 0;
    if (nextFastStops >= MAX_CONSECUTIVE_FAST_STOPS) {
      state.consecutiveFastStops = nextFastStops;
      state.lastRoundMs = now;
      state.updatedAtMs = now;
      nextSessions[convId] = state;
      return { output: {}, nextSessions: pruneSessions(nextSessions), mutated: true, convId };
    }

    state.rounds = Number(state.rounds || 0) + 1;
    state.lastRoundAt = new Date(now).toISOString();
    state.lastRoundMs = now;
    state.consecutiveFastStops = nextFastStops;
    state.updatedAtMs = now;
    nextSessions[convId] = state;

    return {
      output: {
        decision: 'continue',
        reason: buildStopContinuationReason(state.rounds, lang),
      },
      nextSessions: pruneSessions(nextSessions),
      mutated: true,
      convId,
    };
  }

  return empty;
}

function readJsonSafe(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    const text = readFileSync(filePath, 'utf8');
    if (text.length > 512 * 1024) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readSessionsMap(sessionsPath) {
  const sessionsDoc = readJsonSafe(sessionsPath);
  const raw = (sessionsDoc && typeof sessionsDoc.sessions === 'object' && !Array.isArray(sessionsDoc.sessions))
    ? sessionsDoc.sessions
    : {};
  return cloneSafeSessions(raw);
}

function delayMs(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function withSessionsLock(sessionsPath, fn) {
  const lockPath = `${sessionsPath}.lock`;
  const lockToken = `${process.pid}:${Date.now()}:${randomBytes(6).toString('hex')}`;
  mkdirSync(dirname(sessionsPath), { recursive: true });
  let acquired = false;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    try {
      const fd = openSync(lockPath, 'wx');
      try { writeSync(fd, `${lockToken}\n`); } catch {}
      try { closeSync(fd); } catch {}
      acquired = true;
      break;
    } catch (err) {
      if (err?.code !== 'EEXIST') break;
      try {
        const st = statSync(lockPath);
        if (Date.now() - (st.mtimeMs || 0) > STALE_LOCK_MS) {
          // Atomically claim stale lock via rename before unlink so concurrent reapers never remove a fresh lock
          const stalePath = `${lockPath}.stale.${process.pid}.${randomBytes(4).toString('hex')}`;
          try {
            renameSync(lockPath, stalePath);
            try { unlinkSync(stalePath); } catch {}
          } catch {}
          continue;
        }
      } catch {
        continue;
      }
      await delayMs(15 + Math.floor(Math.random() * 20));
    }
  }
  try {
    return await fn(acquired);
  } finally {
    if (acquired) {
      try {
        const currentToken = readFileSync(lockPath, 'utf8').trim();
        if (currentToken === lockToken) unlinkSync(lockPath);
      } catch {}
    }
  }
}

function readStdinText() {
  return new Promise(resolvePromise => {
    const chunks = [];
    let total = 0;
    let done = false;
    const finish = val => {
      if (done) return;
      done = true;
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

    const rawCfg = readJsonSafe(configPath);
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
