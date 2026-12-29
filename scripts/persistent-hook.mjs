import { closeSync, constants, fstatSync, openSync, readSync, realpathSync } from 'node:fs';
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
const MAX_INITIAL_GOAL_CHARS = 240;
const MAX_LATEST_NOTE_CHARS = 160;
const MAX_TRANSCRIPT_SCAN_BYTES = 64 * 1024;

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

// Secret & credential patterns stripped before storing user goal snippets on disk
const SECRET_PATTERNS = [
  { re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gi, keepKey: false },
  { re: /\b(?:sk|pk|rk)-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}\b/g, keepKey: false },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, keepKey: false },
  { re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, keepKey: false },
  { re: /\bAIza[0-9A-Za-z_-]{20,}\b/g, keepKey: false },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, keepKey: false },
  { re: /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi, keepKey: false },
  { re: /\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*(?:"[^"\r\n]{1,256}"|'[^'\r\n]{1,256}'|[^\s'",;]{4,})/gi, keepKey: true },
];

function unwrapUserRequestText(text) {
  if (typeof text !== 'string') return '';
  const reqMatch = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/i.exec(text);
  if (reqMatch && reqMatch[1]) return reqMatch[1];
  return text
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?(?:<\/ADDITIONAL_METADATA>|$)/gi, ' ')
    .replace(/<\/?(?:USER_REQUEST|SYSTEM_MESSAGE|ADDITIONAL_METADATA)>/gi, ' ');
}

export function isExplicitUserCancel(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  const unwrapped = unwrapUserRequestText(text).trim();
  if (!unwrapped) return false;
  return USER_CANCEL_RE.test(unwrapped);
}

/**
 * Redacts credentials/secrets, extracts inner <USER_REQUEST> when present,
 * strips <ADDITIONAL_METADATA> blocks and control chars, collapses whitespace,
 * and caps length cleanly so stored goal anchors are always safe and compact.
 */
export function sanitizeGoalSnippet(text, maxChars = MAX_INITIAL_GOAL_CHARS) {
  if (typeof text !== 'string') return '';
  let cleaned = unwrapUserRequestText(text).replace(/[\u0000-\u001f\u007f]+/g, ' ');
  for (const rule of SECRET_PATTERNS) {
    cleaned = rule.keepKey
      ? cleaned.replace(rule.re, (_match, keyName) => `${keyName}=[REDACTED]`)
      : cleaned.replace(rule.re, '[REDACTED]');
  }
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

/**
 * Trims any incomplete trailing UTF-8 multibyte character when a fixed-size
 * byte buffer slices through the middle of a 2..4-byte sequence.
 */
function trimIncompleteUtf8Tail(buf) {
  const len = buf.length;
  if (len === 0) return buf;
  let leadIdx = len - 1;
  const minIdx = Math.max(0, len - 4);
  while (leadIdx > minIdx && (buf[leadIdx] & 0xc0) === 0x80) {
    leadIdx -= 1;
  }
  const lead = buf[leadIdx];
  let expected = 1;
  if ((lead & 0x80) === 0x00) expected = 1;
  else if ((lead & 0xe0) === 0xc0) expected = 2;
  else if ((lead & 0xf0) === 0xe0) expected = 3;
  else if ((lead & 0xf8) === 0xf0) expected = 4;
  else return buf.subarray(0, leadIdx);
  return (len - leadIdx) < expected ? buf.subarray(0, leadIdx) : buf;
}

function extractTruncatedUserContent(line) {
  // Only match top-level USER_INPUT / USER_EXPLICIT records (no nested `{` before `"content"`)
  const contentMatch = /"content"\s*:\s*"/.exec(line);
  if (!contentMatch) return '';
  const prefix = line.slice(0, contentMatch.index);
  const openIdx = prefix.indexOf('{');
  if (openIdx < 0) return '';
  const flatPrefix = prefix.slice(openIdx + 1);
  if (flatPrefix.includes('{') || flatPrefix.includes('}')) return '';
  const isUserType = /"type"\s*:\s*"USER_INPUT"/.test(flatPrefix);
  const isUserSource = /"source"\s*:\s*"USER_EXPLICIT"/.test(flatPrefix) && !/"type"\s*:\s*"(?!USER_INPUT")/.test(flatPrefix);
  if (!isUserType && !isUserSource) return '';

  const afterQuote = line.slice(contentMatch.index + contentMatch[0].length);
  const valMatch = /^((?:\\.|[^"\\])*)/.exec(afterQuote);
  if (!valMatch || !valMatch[1]) return '';
  // Strip incomplete trailing backslash or truncated \uXXXX escape at 64 KiB boundary
  const safeEscaped = valMatch[1].replace(/\\(?:u[0-9a-fA-F]{0,3})?$/, '');
  if (!safeEscaped) return '';
  try {
    return JSON.parse(`"${safeEscaped}"`);
  } catch {
    return '';
  }
}

/**
 * Safely reads at most the first 64 KiB of an Antigravity JSONL transcript to
 * recover the conversation's TRUE opening user request when Persistent Mode is
 * enabled mid-conversation. Uses O_NOFOLLOW | O_NONBLOCK + fstatSync(fd) to
 * prevent symlink/FIFO TOCTOU races, preserves UTF-8 boundaries, and always
 * fails quietly to ''.
 */
export function extractInitialGoalFromTranscript(transcriptPath, maxChars = MAX_INITIAL_GOAL_CHARS) {
  if (typeof transcriptPath !== 'string' || !transcriptPath.trim()) return '';
  const target = transcriptPath.trim();
  let fd = null;
  try {
    const flags = (constants.O_RDONLY || 0) | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0);
    fd = openSync(target, flags);
    const fst = fstatSync(fd);
    if (!fst.isFile() || fst.size <= 0) return '';
    const toRead = Math.min(fst.size, MAX_TRANSCRIPT_SCAN_BYTES);
    const buf = Buffer.allocUnsafe(toRead);
    const bytesRead = readSync(fd, buf, 0, toRead, 0);
    if (bytesRead <= 0) return '';
    const rawSlice = buf.subarray(0, bytesRead);
    const safeSlice = fst.size > bytesRead ? trimIncompleteUtf8Tail(rawSlice) : rawSlice;
    const chunk = safeSlice.toString('utf8');
    const lines = chunk.split(/\r?\n/);
    for (let i = 0; i < lines.length && i < 40; i += 1) {
      const line = lines[i].trim();
      if (!line) continue;
      let entry = null;
      try {
        entry = JSON.parse(line);
      } catch {
        // Only apply truncated-JSON fallback on the final line of a truncated scan
        if (i === lines.length - 1) {
          const decoded = extractTruncatedUserContent(line);
          const cleaned = sanitizeGoalSnippet(decoded, maxChars);
          if (cleaned && !isExplicitUserCancel(cleaned)) return cleaned;
        }
        continue;
      }
      if (!entry || typeof entry !== 'object') continue;
      const type = String(entry.type || '').toUpperCase();
      const source = String(entry.source || '').toUpperCase();
      if (type !== 'USER_INPUT' && source !== 'USER_EXPLICIT') continue;
      const rawContent = typeof entry.content === 'string'
        ? entry.content
        : (typeof entry.text === 'string' ? entry.text : '');
      const cleaned = sanitizeGoalSnippet(rawContent, maxChars);
      if (cleaned && !isExplicitUserCancel(cleaned)) return cleaned;
    }
    return '';
  } catch {
    return '';
  } finally {
    if (fd !== null) {
      try { closeSync(fd); } catch {}
    }
  }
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
      return '当前策略 [严格验证 / 苛刻证伪]：用反例与真实测试无情证伪已做成果，优先深挖真实 Bug、边界条件、并发/异常路径、安全漏洞与自动化验证缺口，直至全链路实测通过。';
    }
    if (strategy === 'ui-polish') {
      return '当前策略 [界面打磨 / 体验苛评]：以挑剔真实用户视角审视当前交付，严苛批评视觉层级、物理交互手感、明暗主题对比度、微动效流畅度与无障碍细节，补齐最破坏体验的短板。';
    }
    return '当前策略 [目标重审自批]：跳出上一轮局部细节，在「初始需求覆盖、潜在诉求满足、实测可靠性、结构简洁性与体验完成度」中揪出离用户真正目标差距最大的短板作为下一终点。';
  }
  if (strategy === 'strict-verify') {
    return 'Strategy [Strict Verify]: ruthlessly try to falsify current work with real tests and edge cases; prioritize real bugs, error/race paths, security gaps, and automated verification until clean.';
  }
  if (strategy === 'ui-polish') {
    return 'Strategy [UI Polish]: critique current deliverables as a demanding real user across visual hierarchy, tactile interaction feel, light/dark contrast, micro-interactions, and keyboard a11y.';
  }
  return 'Strategy [Goal Re-Audit]: step back from the previous turn and isolate the largest gap against the user’s true goal across explicit needs, latent expectations, verified reliability, and finish quality.';
}

function roundCritiqueLens(roundNum, lang) {
  const n = Math.max(1, Number(roundNum) || 1);
  if (lang === 'zh-CN') {
    if (n === 1) {
      return '本轮审视视角 [第 1 轮 · 意图对齐与盲区曝光]：严厉质问首版是否只是“表面交差”——哪些初始要求做得不够彻底？哪些用户没明说但必然关心的潜在需求被漏掉了？直接把最大结构性短板定为下一终点。';
    }
    if (n === 2) {
      return '本轮审视视角 [第 2 轮 · 真实使用证伪与硬伤攻坚]：假定自己是挑剔的真实使用者，从头实测完整路径，不留情面地批判最容易露馅、最破坏体验或最脆弱的硬伤，直接攻克并拿出复验实证。';
    }
    return '本轮审视视角 [深度收敛 · 全局一致性与终极目标体检]：退回全局视角检查前几轮是否引入补丁痕迹、边界漏洞、冗余产物或体验割裂，聚焦真正交付标准做最后一公里攻坚；严禁为凑轮次制造无效改动。';
  }
  if (n === 1) {
    return 'Round Focus [Round #1 · Intent Alignment & Blind-Spot Audit]: challenge whether the first pass only looked done on paper—what explicit needs remain shallow, and what implicit user goals were missed? Make the biggest structural gap your next target.';
  }
  if (n === 2) {
    return 'Round Focus [Round #2 · Adversarial Real-World Verification]: test the deliverable end-to-end like a skeptical user, harshly expose the defects most likely to fail or disappoint in real use, fix them cleanly, and re-verify with real evidence.';
  }
  return 'Round Focus [Deep Convergence · End-to-End Coherence]: zoom back out to audit regressions, patchwork compromises, edge gaps, and polish against the user’s ultimate goal—close genuine high-leverage gaps only; never invent busywork.';
}

export function buildPreInvocationPrompt(lang, strategy = 'recursive', { initialGoal = '' } = {}) {
  const goal = sanitizeGoalSnippet(initialGoal, MAX_INITIAL_GOAL_CHARS);
  if (lang === 'zh-CN') {
    const lines = [
      '[Codex 持续模式 ∞ 已启用 · 目标重审与严厉自批]',
      '当前任务运行于持续自迭代状态（Persistent Mode ∞），严禁机械续写或无意义增加下文：',
      '1. 重审初始意图与潜在需求：始终回到用户的初始要求通盘审视，不只核对字面条目，更深挖用户没明说但真正想达成的最终目的、使用场景与质量标准。',
      '2. 严厉审视与自我批评：每次推进都必须基于真实证据（代码/测试/构建/界面/实测结果）无情批评自己已做工作中的敷衍、方向偏差、脆弱边界与体验短板，绝不自我安慰或过早收工。',
      '3. 以真正目标确立下一个终点：抛弃低价值枝节延续，将离用户真正目标差距最大的核心缺口确立为下一明确终点，干净落地并实测闭环；可按需派发无记忆子智能体做对抗式审查。',
      `4. ${strategyFocus(strategy, lang)}`,
      '5. 严守既有权限与安全边界：未经用户明确批准，不得扩大权限或执行不可逆的外部写操作（如 git push、删除用户数据、外发请求或计费操作）。',
    ];
    if (goal) {
      lines.splice(2, 0, `初始目标锚点：「${goal}」`);
    }
    return lines.join('\n');
  }
  const lines = [
    '[Codex Persistent Mode ∞ Active · Goal Re-Audit & Harsh Self-Critique]',
    'This task is running in Persistent Mode ∞. Do NOT treat follow-up rounds as mindless continuation or padding:',
    '1. Re-examine initial & latent intent: continually step back to the user’s original request and uncover both explicit requirements and unstated real-world expectations or finish criteria.',
    '2. Harsh, evidence-backed self-critique: audit everything already built against real evidence (tests/builds/UI/runtime) as a tough reviewer—expose shallow work, drift, missed intent, or brittle edges instead of settling early.',
    '3. Re-anchor the next concrete finish line: discard low-value tinkering; pick the single highest-impact gap separating current work from the user’s true goal, execute cleanly, and re-verify (optionally via a fresh memoryless reviewer subagent).',
    `4. ${strategyFocus(strategy, lang)}`,
    '5. Preserve existing permissions and safety boundaries: never widen permissions or perform irreversible external actions (git push, deleting user data, external sends, billing) without explicit user approval.',
  ];
  if (goal) {
    lines.splice(2, 0, `Initial Goal Anchor: "${goal}"`);
  }
  return lines.join('\n');
}

export function buildStopContinuationReason(
  roundNum,
  lang,
  { maxRounds = 0, strategy = 'recursive', initialGoal = '', latestUserNote = '' } = {}
) {
  const cap = Number.isInteger(maxRounds) && maxRounds > 0 ? maxRounds : 0;
  const goal = sanitizeGoalSnippet(initialGoal, MAX_INITIAL_GOAL_CHARS);
  const note = sanitizeGoalSnippet(latestUserNote, MAX_LATEST_NOTE_CHARS);

  if (lang === 'zh-CN') {
    const label = cap > 0 ? `第 ${roundNum} / ${cap} 轮` : `第 ${roundNum} 轮`;
    const lines = [
      `[持续模式 ∞ · 目标重审与严厉自批 ${label}]`,
      '禁止顺着上一轮机械延续或无意义扩写下文！请退回全局，按以下闭环重新推进：',
    ];
    if (goal) {
      lines.push(`• 初始目标锚点：「${goal}」`);
      if (note && note !== goal) lines.push(`• 用户追补说明：「${note}」`);
    } else {
      lines.push('• 初始目标锚点：先回读对话最初的用户原始要求与全部补充说明。');
    }
    lines.push(
      '1. 整体重审与潜在需求：对照初始要求，挖出用户可能潜含的真实目标、使用场景与尚未满足的隐含期待。',
      '2. 严厉审视与批评已做任务：用真实证据（运行测试、查产物、验界面）不留情面地批判已做成果中的硬伤、敷衍处、方向偏差或遗漏项。',
      '3. 面向用户真正目标重定下一个终点：只锁定离真正目标差距最大的一项关键缺口作为本轮新终点，彻底攻克并实测复验，严禁凑数改动。',
      roundCritiqueLens(roundNum, lang),
      strategyFocus(strategy, lang),
    );
    return lines.join('\n');
  }

  const label = cap > 0 ? `Round #${roundNum} / ${cap}` : `Round #${roundNum}`;
  const lines = [
    `[Persistent Mode ∞ · Goal Re-Audit & Self-Critique ${label}]`,
    'Do NOT mindlessly continue your previous reply or add filler text. Zoom out and run a strict reset-and-critique cycle:',
  ];
  if (goal) {
    lines.push(`• Initial Goal Anchor: "${goal}"`);
    if (note && note !== goal) lines.push(`• Latest User Addendum: "${note}"`);
  } else {
    lines.push('• Initial Goal Anchor: re-read the user’s original opening request and every follow-up constraint in this conversation.');
  }
  lines.push(
    '1. Re-audit explicit & latent needs: re-evaluate the user’s initial request and identify unstated expectations, real-world workflows, or hidden requirements still unmet.',
    '2. Harshly critique your own completed work: inspect real evidence (tests, builds, runtime, UI) and call out genuine flaws, shortcuts, drift, or brittle assumptions without excusing them.',
    '3. Set the next finish line toward the user’s true goal: pick the highest-leverage gap that moves deliverables closest to what the user truly wants, execute cleanly, and verify with real evidence—never fabricate busywork.',
    roundCritiqueLens(roundNum, lang),
    strategyFocus(strategy, lang),
  );
  return lines.join('\n');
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
  // while preserving `injected` and `initialGoal`/`latestUserNote` so re-arming mid-conversation
  // never bloats PreInvocation or loses track of the user's original intent.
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
        initialGoal: typeof prevState.initialGoal === 'string' ? prevState.initialGoal : '',
        initialGoalFromTranscript: Boolean(prevState.initialGoalFromTranscript),
        latestUserNote: typeof prevState.latestUserNote === 'string' ? prevState.latestUserNote : '',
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

  // Track sanitized initial goal anchor + latest distinct follow-up note.
  // When transcriptPath is available and initialGoal hasn't been confirmed from
  // the transcript yet, recover the true Turn-1 opening goal and preserve any
  // previously captured follow-up text as latestUserNote.
  let goalChanged = false;
  const transcriptPath = typeof input.transcriptPath === 'string' && input.transcriptPath.trim()
    ? input.transcriptPath.trim()
    : (typeof input.transcript_path === 'string' && input.transcript_path.trim() ? input.transcript_path.trim() : '');
  if (transcriptPath && !state.initialGoalFromTranscript) {
    const openingGoal = extractInitialGoalFromTranscript(transcriptPath, MAX_INITIAL_GOAL_CHARS);
    if (openingGoal) {
      const prevGoal = typeof state.initialGoal === 'string' ? state.initialGoal : '';
      if (prevGoal && prevGoal !== openingGoal && !state.latestUserNote) {
        state.latestUserNote = sanitizeGoalSnippet(prevGoal, MAX_LATEST_NOTE_CHARS);
      }
      state.initialGoal = openingGoal;
      state.initialGoalFromTranscript = true;
      goalChanged = true;
    }
  }
  const cleanGoal = sanitizeGoalSnippet(userInput, MAX_INITIAL_GOAL_CHARS);
  if (cleanGoal) {
    if (!state.initialGoal) {
      state.initialGoal = cleanGoal;
      goalChanged = true;
    } else if (cleanGoal !== state.initialGoal) {
      const cleanNote = sanitizeGoalSnippet(userInput, MAX_LATEST_NOTE_CHARS);
      if (cleanNote && cleanNote !== state.latestUserNote) {
        state.latestUserNote = cleanNote;
        goalChanged = true;
      }
    }
  }

  if (eventName === 'PreInvocation') {
    if (state.injected) {
      if (rearmed || goalChanged) {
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
              systemMessage: buildPreInvocationPrompt(lang, cfg.persistentStrategy, {
                initialGoal: state.initialGoal,
              }),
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
          initialGoal: state.initialGoal,
          latestUserNote: state.latestUserNote,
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
