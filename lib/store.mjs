import { randomBytes } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const PLUGIN_ID = 'agy-powertools-mods-codex-effort-slider';
export const PLUGIN_VERSION = '1.4.0';
export const SETTINGS_SCHEMA_VERSION = 1;

export const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const MAX_JSON_FILE_BYTES = 512 * 1024;
export const MAX_TRACKED_SESSIONS = 50;
export const STALE_LOCK_MS = 15_000;

export const VALID_ENTRY_MODES = Object.freeze(['slider-first', 'model-first']);
export const VALID_MOTIONS = Object.freeze(['full', 'fast', 'quick']);
export const VALID_TICKS = Object.freeze(['codex', 'dim', 'hidden']);
export const VALID_LANGUAGES = Object.freeze(['auto', 'zh-CN', 'en']);
export const VALID_PERSISTENT_STRATEGIES = Object.freeze(['recursive', 'strict-verify', 'ui-polish']);
export const VALID_SESSION_ACTIONS = Object.freeze(['pause', 'resume', 'reset', 'clear-inactive']);

export const DEFAULT_CONFIG = Object.freeze({
  v: SETTINGS_SCHEMA_VERSION,
  enabled: true,
  entryMode: 'slider-first',
  motion: 'full',
  reachedTicks: 'codex',
  showQuotaWarning: true,
  showSelectEffortLabel: true,
  showSparkles: true,
  rememberPerModelEffort: true,
  enablePersistentMode: true,
  persistentMode: false,
  persistentActivatedAt: 0,
  persistentMaxRounds: 0,
  persistentStrategy: 'recursive',
  language: 'auto',
  modelEfforts: {},
});

let tmpCounter = 0;

export function sanitizeEffortKey(raw) {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (cleaned === 'extra' || cleaned === 'extrahigh') cleaned = 'xhigh';
  return /^[a-z][a-z0-9_-]{0,23}$/.test(cleaned) ? cleaned : '';
}

export function sanitizeConversationId(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().slice(0, 128);
  if (!cleaned || FORBIDDEN_KEYS.has(cleaned)) return '';
  return cleaned;
}

function sanitizeModelEfforts(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  const keys = Object.keys(raw);
  let count = 0;
  for (const k of keys) {
    if (count >= 120) break;
    if (!Object.hasOwn(raw, k)) continue;
    const key = typeof k === 'string' ? k.trim().slice(0, 120) : '';
    const val = sanitizeEffortKey(raw[k]);
    if (!key || FORBIDDEN_KEYS.has(key) || !val) continue;
    out[key] = val;
    count += 1;
  }
  return out;
}

function sanitizeNonNegInt(raw, fallback, max) {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= max) return raw;
  if (typeof fallback === 'number' && Number.isInteger(fallback) && fallback >= 0 && fallback <= max) return fallback;
  return 0;
}

/**
 * Normalizes plugin settings.
 * Passive disk loads leave `synthesizeActivationId` false so a missing/0
 * `persistentActivatedAt` deterministically resolves to `1` across processes
 * instead of generating a new `Date.now()` on every read/hook call.
 */
export function normalizeConfig(
  raw,
  base = DEFAULT_CONFIG,
  { replaceModelEfforts = false, synthesizeActivationId = false, now = Date.now() } = {}
) {
  const fallback = base && typeof base === 'object' ? base : DEFAULT_CONFIG;
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};

  const pickBool = (k, def) => (typeof src[k] === 'boolean' ? src[k] : (typeof fallback[k] === 'boolean' ? fallback[k] : def));
  const pickEnum = (k, allowed, def) => {
    if (allowed.includes(src[k])) return src[k];
    if (allowed.includes(fallback[k])) return fallback[k];
    return def;
  };

  let nextModelEfforts;
  if (src.modelEfforts !== undefined) {
    const cleanSrc = sanitizeModelEfforts(src.modelEfforts);
    nextModelEfforts = replaceModelEfforts
      ? cleanSrc
      : { ...sanitizeModelEfforts(fallback.modelEfforts), ...cleanSrc };
  } else {
    nextModelEfforts = sanitizeModelEfforts(fallback.modelEfforts);
  }

  const enablePersistentMode = pickBool('enablePersistentMode', true);
  const rawPersistent = pickBool('persistentMode', false);
  const persistentMode = enablePersistentMode ? rawPersistent : false;

  let persistentActivatedAt = sanitizeNonNegInt(
    src.persistentActivatedAt,
    fallback.persistentActivatedAt,
    Number.MAX_SAFE_INTEGER
  );
  if (!persistentMode) {
    persistentActivatedAt = 0;
  } else if (persistentActivatedAt <= 0) {
    persistentActivatedAt = synthesizeActivationId
      ? Math.max(1, Math.floor(Number(now) || Date.now()))
      : 1;
  } else if (
    synthesizeActivationId &&
    !fallback.persistentMode &&
    src.persistentMode === true &&
    !(typeof src.persistentActivatedAt === 'number' && Number.isInteger(src.persistentActivatedAt) && src.persistentActivatedAt > 0)
  ) {
    persistentActivatedAt = Math.max(1, Math.floor(Number(now) || Date.now()));
  }

  const persistentMaxRounds = sanitizeNonNegInt(src.persistentMaxRounds, fallback.persistentMaxRounds, 500);

  return {
    v: SETTINGS_SCHEMA_VERSION,
    enabled: pickBool('enabled', true),
    entryMode: pickEnum('entryMode', VALID_ENTRY_MODES, 'slider-first'),
    motion: pickEnum('motion', VALID_MOTIONS, 'full'),
    reachedTicks: pickEnum('reachedTicks', VALID_TICKS, 'codex'),
    showQuotaWarning: pickBool('showQuotaWarning', true),
    showSelectEffortLabel: pickBool('showSelectEffortLabel', true),
    showSparkles: pickBool('showSparkles', true),
    rememberPerModelEffort: pickBool('rememberPerModelEffort', true),
    enablePersistentMode,
    persistentMode,
    persistentActivatedAt,
    persistentMaxRounds,
    persistentStrategy: pickEnum('persistentStrategy', VALID_PERSISTENT_STRATEGIES, 'recursive'),
    language: pickEnum('language', VALID_LANGUAGES, 'auto'),
    modelEfforts: nextModelEfforts,
  };
}

export function readJsonFileSafe(filePath, { maxBytes = MAX_JSON_FILE_BYTES } = {}) {
  try {
    if (!existsSync(filePath)) return { ok: false, reason: 'missing', error: null, stat: null };
    const st = statSync(filePath);
    if ((st.size || 0) > maxBytes) {
      return { ok: false, reason: 'too_large', error: `File exceeds ${maxBytes} bytes`, stat: st };
    }
    const text = readFileSync(filePath, 'utf8');
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      return { ok: false, reason: 'too_large', error: `File exceeds ${maxBytes} bytes`, stat: st };
    }
    try {
      const value = JSON.parse(text);
      return { ok: true, value, reason: 'ok', error: null, stat: st };
    } catch (err) {
      return { ok: false, reason: 'invalid_json', error: err?.message || 'Invalid JSON', stat: st };
    }
  } catch (err) {
    return { ok: false, reason: 'read_error', error: err?.message || String(err), stat: null };
  }
}

/**
 * Read-only lookup of agy-powertools language preference so our companion mod
 * naturally matches the user's chosen UI language when language === 'auto'.
 * Never reads credentials, tokens, or unrelated fields.
 */
export function detectPowertoolsLanguage(home = homedir(), env = process.env) {
  const candidates = [];
  const appDataDir = typeof env?.ANTIGRAVITY_APP_DATA_DIR === 'string' && env.ANTIGRAVITY_APP_DATA_DIR.trim()
    ? resolve(env.ANTIGRAVITY_APP_DATA_DIR.trim())
    : '';
  if (appDataDir && home === homedir()) {
    candidates.push(join(appDataDir, 'plugin_data', 'agy-powertools', 'settings.json'));
  }
  candidates.push(join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools', 'settings.json'));
  for (const settingsPath of candidates) {
    const res = readJsonFileSafe(settingsPath);
    if (!res.ok || !res.value || typeof res.value !== 'object') continue;
    const lang = typeof res.value.language === 'string' ? res.value.language.trim() : '';
    if (!lang || lang === 'auto') continue;
    return lang.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
  }
  return '';
}

export function resolveEffectiveLanguage(configLang, home = homedir(), env = process.env) {
  if (configLang === 'zh-CN' || configLang === 'en') return configLang;
  const ptLang = detectPowertoolsLanguage(home, env);
  if (ptLang) return ptLang;
  let intlLocale = '';
  try {
    intlLocale = Intl.DateTimeFormat().resolvedOptions().locale || '';
  } catch {}
  const sysLocale = String(env?.LC_ALL || env?.LANG || env?.LANGUAGE || intlLocale || '').toLowerCase();
  return sysLocale.startsWith('zh') ? 'zh-CN' : 'en';
}

function sleepSyncMs(ms) {
  if (ms <= 0) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) { /* fallback */ }
  }
}

export function atomicWriteJson(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true });
  tmpCounter += 1;
  const nonce = randomBytes(4).toString('hex');
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${tmpCounter}.${nonce}.tmp`;
  const payload = `${JSON.stringify(data, null, 2)}\n`;
  try {
    writeFileSync(tmpPath, payload, 'utf8');
    let lastErr = null;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        renameSync(tmpPath, filePath);
        return;
      } catch (err) {
        lastErr = err;
        if (err?.code !== 'EPERM' && err?.code !== 'EBUSY' && err?.code !== 'EACCES') throw err;
        if (attempt < 5) sleepSyncMs(15 * attempt);
      }
    }
    throw lastErr;
  } catch (err) {
    try { unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

export function resolvePluginDataDir({ home = homedir(), dataDir, env = process.env } = {}) {
  if (dataDir) return resolve(dataDir);
  const fromEnv = typeof env?.AGY_PLUGIN_DATA_DIR === 'string' ? env.AGY_PLUGIN_DATA_DIR.trim() : '';
  if (fromEnv) return resolve(fromEnv);
  // Inside DeepSeek Harness (when not running under Antigravity), keep plugin state under DSH home.
  // Only activate when caller left `home` at the OS default so isolated tests/tools stay clean.
  const dshHome = typeof env?.DSH_HOME === 'string' ? env.DSH_HOME.trim() : '';
  const runningInAgy = Boolean(env?.ANTIGRAVITY_APP_DATA_DIR || env?.ANTIGRAVITY_SIDECAR_WEB_PORT);
  const runningInDsh = !runningInAgy && Boolean(dshHome || env?.DSH_PROFILE || env?.DSH_PROFILE_DIR);
  if (runningInDsh && home === homedir()) {
    const baseHome = dshHome ? resolve(dshHome) : join(home, '.dsh');
    return join(baseHome, 'agy-infinity', 'data');
  }
  return join(home, '.gemini', 'antigravity', 'plugin_data', PLUGIN_ID);
}

export function cloneSafeSessions(sessionsObj) {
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

function isSessionActiveLike(s) {
  if (!s || typeof s !== 'object') return false;
  return !s.cancelled && !s.paused && !s.haltedReason;
}

export function pruneSessions(sessionsObj, maxTracked = MAX_TRACKED_SESSIONS) {
  const safe = cloneSafeSessions(sessionsObj);
  const keys = Object.keys(safe);
  if (keys.length <= maxTracked) return safe;
  keys.sort((a, b) => {
    const activeDiff = Number(isSessionActiveLike(safe[b])) - Number(isSessionActiveLike(safe[a]));
    if (activeDiff !== 0) return activeDiff;
    return Number(safe[b]?.updatedAtMs || 0) - Number(safe[a]?.updatedAtMs || 0);
  });
  const kept = Object.create(null);
  for (let i = 0; i < maxTracked; i += 1) {
    kept[keys[i]] = safe[keys[i]];
  }
  return kept;
}

function delayMs(ms) {
  return new Promise(r => setTimeout(r, ms));
}

export async function withSessionsLock(sessionsPath, fn, { maxAttempts = 25, staleLockMs = STALE_LOCK_MS } = {}) {
  const lockPath = `${sessionsPath}.lock`;
  const lockToken = `${process.pid}:${Date.now()}:${randomBytes(6).toString('hex')}`;
  mkdirSync(dirname(sessionsPath), { recursive: true });
  let acquired = false;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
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
        if (Date.now() - (st.mtimeMs || 0) > staleLockMs) {
          // Atomically claim stale lock via rename before unlink so concurrent reapers never remove a fresh lock
          const stalePath = `${lockPath}.stale.${process.pid}.${randomBytes(4).toString('hex')}`;
          try {
            renameSync(lockPath, stalePath);
            try { unlinkSync(stalePath); } catch {}
          } catch {
            try { unlinkSync(stalePath); } catch {}
          }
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

function truncateSessionId(id) {
  if (id.length <= 18) return id;
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
}

function classifySessionStatus(s, isCurrentActivation) {
  if (s.cancelled) return 'cancelled';
  if (s.paused) return 'paused';
  if (s.haltedReason) return 'halted';
  if (!isCurrentActivation) return 'previous';
  if (Number(s.rounds || 0) > 0) return 'active';
  return 'idle';
}

export function summarizePersistentSessions(sessionsDoc, cfg, { maxItems = 20 } = {}) {
  const armed = Boolean(cfg?.persistentMode && Number(cfg?.persistentActivatedAt) > 0);
  const base = {
    activeSessions: 0,
    totalRounds: 0,
    lastRoundAt: null,
    cancelledSessions: 0,
    haltedSessions: 0,
    pausedSessions: 0,
    lastStopReason: null,
    sessions: [],
  };
  const rawSessions = sessionsDoc && sessionsDoc.sessions && typeof sessionsDoc.sessions === 'object' && !Array.isArray(sessionsDoc.sessions)
    ? sessionsDoc.sessions
    : null;
  if (!rawSessions) return base;

  const entries = [];
  let mostRecentReason = null;
  let mostRecentReasonAt = -1;
  let mostRecentActiveReason = null;
  let mostRecentActiveReasonAt = -1;

  for (const id of Object.keys(rawSessions)) {
    if (!Object.hasOwn(rawSessions, id) || FORBIDDEN_KEYS.has(id)) continue;
    const s = rawSessions[id];
    if (!s || typeof s !== 'object' || Array.isArray(s)) continue;

    const actId = Number(s.activationId || 0);
    const isCurrent = armed && actId === Number(cfg.persistentActivatedAt);
    const rounds = Number.isFinite(Number(s.rounds)) && Number(s.rounds) > 0 ? Math.floor(Number(s.rounds)) : 0;
    const updatedAtMs = Number.isFinite(Number(s.updatedAtMs)) ? Number(s.updatedAtMs) : 0;
    const reason = typeof s.haltedReason === 'string' && s.haltedReason
      ? s.haltedReason
      : (typeof s.lastStopReason === 'string' && s.lastStopReason ? s.lastStopReason : null);
    const status = classifySessionStatus(s, isCurrent);

    if (reason && updatedAtMs >= mostRecentReasonAt) {
      mostRecentReasonAt = updatedAtMs;
      mostRecentReason = reason;
    }

    if (isCurrent) {
      if (reason && updatedAtMs >= mostRecentActiveReasonAt) {
        mostRecentActiveReasonAt = updatedAtMs;
        mostRecentActiveReason = reason;
      }
      if (s.cancelled) {
        base.cancelledSessions += 1;
      } else if (s.paused) {
        base.pausedSessions += 1;
      } else if (s.haltedReason) {
        base.haltedSessions += 1;
      } else if (rounds > 0) {
        base.totalRounds += rounds;
        base.activeSessions += 1;
        if (typeof s.lastRoundAt === 'string' && (!base.lastRoundAt || s.lastRoundAt > base.lastRoundAt)) {
          base.lastRoundAt = s.lastRoundAt;
        }
      }
    }

    entries.push({
      id: id.slice(0, 128),
      displayId: truncateSessionId(id.slice(0, 128)),
      rounds,
      injected: Boolean(s.injected),
      cancelled: Boolean(s.cancelled),
      paused: Boolean(s.paused),
      activationId: actId,
      isCurrentActivation: isCurrent,
      status,
      lastStopReason: typeof s.lastStopReason === 'string' ? s.lastStopReason.slice(0, 64) : null,
      haltedReason: typeof s.haltedReason === 'string' ? s.haltedReason.slice(0, 64) : null,
      consecutiveFastStops: Number.isFinite(Number(s.consecutiveFastStops)) ? Math.max(0, Math.floor(Number(s.consecutiveFastStops))) : 0,
      startedAt: typeof s.startedAt === 'string' ? s.startedAt : null,
      lastRoundAt: typeof s.lastRoundAt === 'string' ? s.lastRoundAt : null,
      initialGoal: typeof s.initialGoal === 'string' && s.initialGoal.trim() ? s.initialGoal.trim().slice(0, 120) : null,
      latestUserNote: typeof s.latestUserNote === 'string' && s.latestUserNote.trim() ? s.latestUserNote.trim().slice(0, 100) : null,
      updatedAtMs,
    });
  }

  entries.sort((a, b) => {
    const curDiff = Number(b.isCurrentActivation) - Number(a.isCurrentActivation);
    if (curDiff !== 0) return curDiff;
    const actDiff = Number(b.status === 'active') - Number(a.status === 'active');
    if (actDiff !== 0) return actDiff;
    return b.updatedAtMs - a.updatedAtMs;
  });

  base.lastStopReason = armed ? mostRecentActiveReason : mostRecentReason;
  base.sessions = entries.slice(0, Math.max(0, maxItems));
  return base;
}

function statSignature(st) {
  if (!st) return null;
  return {
    mtimeMs: st.mtimeMs || 0,
    ctimeMs: st.ctimeMs || 0,
    size: st.size || 0,
    ino: st.ino || 0,
  };
}

function sameSignature(a, b) {
  if (!a || !b) return false;
  return a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && a.size === b.size && a.ino === b.ino;
}

export function createConfigStore({ home = homedir(), dataDir, env = process.env } = {}) {
  const resolvedDataDir = resolvePluginDataDir({ home, dataDir, env });
  const configPath = join(resolvedDataDir, 'settings.json');
  const runtimePath = join(resolvedDataDir, 'runtime.json');
  const persistentSessionsPath = join(resolvedDataDir, 'persistent-sessions.json');

  let current = normalizeConfig(DEFAULT_CONFIG, DEFAULT_CONFIG, { replaceModelEfforts: true });
  let lastSig = null;
  let settingsHealth = 'missing';
  let lastSettingsError = null;
  let sessionsHealth = 'missing';
  let lastSessionsError = null;
  let lastPersistError = null;
  let lastPersistAt = null;

  const initialRead = readJsonFileSafe(configPath);
  if (initialRead.ok) {
    current = normalizeConfig(initialRead.value, DEFAULT_CONFIG, { replaceModelEfforts: true });
    lastSig = statSignature(initialRead.stat);
    settingsHealth = 'ok';
  } else {
    settingsHealth = initialRead.reason;
    lastSettingsError = initialRead.error;
  }

  function reloadIfChanged() {
    try {
      if (!existsSync(configPath)) {
        settingsHealth = 'missing';
        lastSettingsError = null;
        if (lastSig !== null) {
          lastSig = null;
          const prevJson = JSON.stringify(current);
          current = normalizeConfig(DEFAULT_CONFIG, DEFAULT_CONFIG, { replaceModelEfforts: true });
          return JSON.stringify(current) !== prevJson;
        }
        return false;
      }
      const st = statSync(configPath);
      const nextSig = statSignature(st);
      if (sameSignature(nextSig, lastSig)) return false;

      const res = readJsonFileSafe(configPath);
      if (!res.ok) {
        settingsHealth = res.reason;
        lastSettingsError = res.error;
        return false;
      }
      const next = normalizeConfig(res.value, DEFAULT_CONFIG, { replaceModelEfforts: true });
      const changed = JSON.stringify(next) !== JSON.stringify(current);
      current = next;
      lastSig = statSignature(res.stat) || nextSig;
      settingsHealth = 'ok';
      lastSettingsError = null;
      return changed;
    } catch (err) {
      settingsHealth = 'read_error';
      lastSettingsError = err?.message || String(err);
      return false;
    }
  }

  function persist() {
    try {
      atomicWriteJson(configPath, current);
      try {
        lastSig = statSignature(statSync(configPath));
      } catch {}
      settingsHealth = 'ok';
      lastSettingsError = null;
      lastPersistError = null;
      lastPersistAt = new Date().toISOString();
      return { ok: true, error: null };
    } catch (err) {
      const message = err?.message || String(err);
      lastPersistError = message;
      return { ok: false, error: message };
    }
  }

  function get() {
    reloadIfChanged();
    return {
      ...current,
      modelEfforts: { ...current.modelEfforts },
    };
  }

  function getPersistentStats() {
    reloadIfChanged();
    const res = readJsonFileSafe(persistentSessionsPath);
    sessionsHealth = res.ok ? 'ok' : res.reason;
    lastSessionsError = res.ok ? null : res.error;
    if (!res.ok) {
      return summarizePersistentSessions(null, current);
    }
    return summarizePersistentSessions(res.value, current);
  }

  function getClientConfig() {
    const cfg = get();
    return {
      ...cfg,
      effectiveLanguage: resolveEffectiveLanguage(cfg.language, home, env),
      version: PLUGIN_VERSION,
    };
  }

  function throwPersistError(message) {
    const err = new Error(`Failed to persist settings: ${message}`);
    err.code = 'PERSIST_FAILED';
    err.statusCode = 500;
    throw err;
  }

  function update(patch = {}, { throwOnPersistError = false } = {}) {
    reloadIfChanged();
    const prev = current;
    if (patch && patch.reset === true) {
      current = normalizeConfig(DEFAULT_CONFIG, DEFAULT_CONFIG, { replaceModelEfforts: true });
    } else {
      current = normalizeConfig(patch, current, {
        replaceModelEfforts: patch?.modelEfforts !== undefined,
        synthesizeActivationId: true,
      });
    }
    const writeRes = persist();
    if (!writeRes.ok && throwOnPersistError) {
      current = prev;
      throwPersistError(writeRes.error);
    }
    return getClientConfig();
  }

  function setModelEffort(modelBase, effortId, { throwOnPersistError = false } = {}) {
    reloadIfChanged();
    const key = typeof modelBase === 'string' ? modelBase.trim().slice(0, 120) : '';
    const val = sanitizeEffortKey(effortId);
    if (!key || FORBIDDEN_KEYS.has(key) || !val) return getClientConfig();
    const prev = current;
    current = normalizeConfig({
      modelEfforts: {
        ...current.modelEfforts,
        [key]: val,
      },
    }, current, { replaceModelEfforts: true });
    const writeRes = persist();
    if (!writeRes.ok && throwOnPersistError) {
      current = prev;
      throwPersistError(writeRes.error);
    }
    return getClientConfig();
  }

  async function mutatePersistentSession({ action, conversationId, now = Date.now() } = {}) {
    reloadIfChanged();
    if (!VALID_SESSION_ACTIONS.includes(action)) {
      return { ok: false, statusCode: 400, error: 'Invalid session action' };
    }
    let cleanConvId = '';
    if (action !== 'clear-inactive') {
      cleanConvId = sanitizeConversationId(conversationId);
      if (!cleanConvId) {
        return { ok: false, statusCode: 400, error: 'Invalid conversationId' };
      }
    }

    return withSessionsLock(persistentSessionsPath, acquired => {
      if (!acquired) {
        return { ok: false, statusCode: 503, error: 'Persistent sessions file is busy' };
      }
      const res = readJsonFileSafe(persistentSessionsPath);
      if (!res.ok && res.reason !== 'missing') {
        sessionsHealth = res.reason;
        lastSessionsError = res.error;
        if (action !== 'clear-inactive') {
          return { ok: false, statusCode: 500, error: `Cannot read sessions: ${res.error}` };
        }
      }
      const sessions = cloneSafeSessions(res.ok ? res.value?.sessions : {});
      let changed = false;
      let affected = 0;

      if (action === 'clear-inactive') {
        const armed = Boolean(current.persistentMode && current.persistentActivatedAt > 0);
        const kept = Object.create(null);
        for (const id of Object.keys(sessions)) {
          const s = sessions[id];
          const isCurrent = armed && Number(s.activationId || 0) === current.persistentActivatedAt;
          const inactive = Boolean(s.cancelled || s.paused || s.haltedReason || !isCurrent);
          if (inactive) {
            affected += 1;
            changed = true;
          } else {
            kept[id] = s;
          }
        }
        if (changed) {
          try {
            atomicWriteJson(persistentSessionsPath, {
              v: 1,
              sessions: pruneSessions(kept),
              updatedAt: new Date(now).toISOString(),
            });
            sessionsHealth = 'ok';
            lastSessionsError = null;
          } catch (err) {
            return { ok: false, statusCode: 500, error: err?.message || 'Failed to write sessions' };
          }
        }
        return {
          ok: true,
          action,
          changed,
          affected,
          persistentStats: summarizePersistentSessions({ v: 1, sessions: changed ? kept : sessions }, current),
        };
      }

      if (!Object.hasOwn(sessions, cleanConvId)) {
        return { ok: false, statusCode: 404, error: 'Session not found' };
      }

      const prev = { ...sessions[cleanConvId] };
      if (action === 'pause') {
        prev.paused = true;
        prev.lastStopReason = 'user_paused';
        prev.updatedAtMs = now;
      } else if (action === 'resume') {
        prev.paused = false;
        prev.cancelled = false;
        prev.haltedReason = null;
        prev.consecutiveFastStops = 0;
        prev.stopTimestamps = [];
        prev.lastStopReason = 'resumed';
        prev.updatedAtMs = now;
      } else if (action === 'reset') {
        prev.activationId = current.persistentActivatedAt > 0 ? current.persistentActivatedAt : (Number(prev.activationId) || 1);
        prev.paused = false;
        prev.cancelled = false;
        prev.rounds = 0;
        prev.haltedReason = null;
        prev.consecutiveFastStops = 0;
        prev.stopTimestamps = [];
        prev.lastRoundAt = null;
        prev.lastRoundMs = 0;
        prev.lastStopReason = 'reset';
        prev.updatedAtMs = now;
      }

      sessions[cleanConvId] = prev;
      changed = true;
      affected = 1;
      const pruned = pruneSessions(sessions);
      try {
        atomicWriteJson(persistentSessionsPath, {
          v: 1,
          sessions: pruned,
          updatedAt: new Date(now).toISOString(),
        });
        sessionsHealth = 'ok';
        lastSessionsError = null;
      } catch (err) {
        return { ok: false, statusCode: 500, error: err?.message || 'Failed to write sessions' };
      }
      return {
        ok: true,
        action,
        changed,
        affected,
        persistentStats: summarizePersistentSessions({ v: 1, sessions: pruned }, current),
      };
    });
  }

  function writeRuntime(info) {
    try {
      atomicWriteJson(runtimePath, {
        ...info,
        pid: process.pid,
        updatedAt: new Date().toISOString(),
      });
      return true;
    } catch {
      return false;
    }
  }

  function clearRuntime() {
    try {
      const res = readJsonFileSafe(runtimePath);
      if (!res.ok) return false;
      if (Number(res.value?.pid) === process.pid) {
        unlinkSync(runtimePath);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function getDiagnostics() {
    return {
      settingsHealth,
      lastSettingsError,
      sessionsHealth,
      lastSessionsError,
      lastPersistError,
      lastPersistAt,
    };
  }

  return {
    dataDir: resolvedDataDir,
    configPath,
    runtimePath,
    persistentSessionsPath,
    get,
    reloadIfChanged,
    getClientConfig,
    getPersistentStats,
    getDiagnostics,
    update,
    setModelEffort,
    mutatePersistentSession,
    writeRuntime,
    clearRuntime,
  };
}
