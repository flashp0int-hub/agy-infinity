import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const PLUGIN_ID = 'agy-powertools-mods-codex-effort-slider';
export const PLUGIN_VERSION = '1.2.0';
export const SETTINGS_SCHEMA_VERSION = 1;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const VALID_ENTRY_MODES = Object.freeze(['slider-first', 'model-first']);
export const VALID_MOTIONS = Object.freeze(['full', 'fast', 'quick']);
export const VALID_TICKS = Object.freeze(['codex', 'dim', 'hidden']);
export const VALID_LANGUAGES = Object.freeze(['auto', 'zh-CN', 'en']);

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
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 0 && n <= max) return n;
  const f = Number(fallback);
  if (Number.isInteger(f) && f >= 0 && f <= max) return f;
  return 0;
}

export function normalizeConfig(raw, base = DEFAULT_CONFIG, { replaceModelEfforts = false, now = Date.now() } = {}) {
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
  } else if (!fallback.persistentMode && src.persistentMode === true && !(Number.isInteger(src.persistentActivatedAt) && src.persistentActivatedAt > 0)) {
    persistentActivatedAt = Math.max(1, Math.floor(Number(now) || Date.now()));
  } else if (persistentMode && persistentActivatedAt <= 0) {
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
    language: pickEnum('language', VALID_LANGUAGES, 'auto'),
    modelEfforts: nextModelEfforts,
  };
}

/**
 * Read-only lookup of agy-powertools language preference so our companion mod
 * naturally matches the user's chosen UI language when language === 'auto'.
 * Never reads credentials, tokens, or unrelated fields.
 */
export function detectPowertoolsLanguage(home = homedir()) {
  const settingsPath = join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools', 'settings.json');
  try {
    if (!existsSync(settingsPath)) return '';
    const raw = readFileSync(settingsPath, 'utf8');
    if (raw.length > 512 * 1024) return '';
    const parsed = JSON.parse(raw);
    const lang = typeof parsed?.language === 'string' ? parsed.language.trim() : '';
    if (!lang || lang === 'auto') return '';
    return lang.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
  } catch {
    return '';
  }
}

export function resolveEffectiveLanguage(configLang, home = homedir(), env = process.env) {
  if (configLang === 'zh-CN' || configLang === 'en') return configLang;
  const ptLang = detectPowertoolsLanguage(home);
  if (ptLang) return ptLang;
  const sysLocale = String(env?.LC_ALL || env?.LANG || Intl.DateTimeFormat().resolvedOptions().locale || '').toLowerCase();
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
  writeFileSync(tmpPath, payload, 'utf8');
  try {
    let lastErr = null;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        renameSync(tmpPath, filePath);
        return;
      } catch (err) {
        lastErr = err;
        if (err?.code !== 'EPERM' && err?.code !== 'EBUSY') throw err;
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
  if (dataDir) return dataDir;
  const fromEnv = typeof env?.AGY_PLUGIN_DATA_DIR === 'string' ? env.AGY_PLUGIN_DATA_DIR.trim() : '';
  if (fromEnv) return fromEnv;
  return join(home, '.gemini', 'antigravity', 'plugin_data', PLUGIN_ID);
}

export function createConfigStore({ home = homedir(), dataDir, env = process.env } = {}) {
  const resolvedDataDir = resolvePluginDataDir({ home, dataDir, env });
  const configPath = join(resolvedDataDir, 'settings.json');
  const runtimePath = join(resolvedDataDir, 'runtime.json');
  const persistentSessionsPath = join(resolvedDataDir, 'persistent-sessions.json');

  let current = normalizeConfig(DEFAULT_CONFIG, DEFAULT_CONFIG, { replaceModelEfforts: true });
  let lastMtimeMs = 0;
  let lastSize = -1;

  try {
    if (existsSync(configPath)) {
      const st = statSync(configPath);
      const parsed = JSON.parse(readFileSync(configPath, 'utf8'));
      current = normalizeConfig(parsed, DEFAULT_CONFIG, { replaceModelEfforts: true });
      lastMtimeMs = st.mtimeMs || 0;
      lastSize = st.size || 0;
    }
  } catch {
    current = normalizeConfig(DEFAULT_CONFIG, DEFAULT_CONFIG, { replaceModelEfforts: true });
  }

  function reloadIfChanged() {
    try {
      if (!existsSync(configPath)) {
        if (lastMtimeMs !== 0 || lastSize !== -1) {
          lastMtimeMs = 0;
          lastSize = -1;
          const prevJson = JSON.stringify(current);
          current = normalizeConfig(DEFAULT_CONFIG, DEFAULT_CONFIG, { replaceModelEfforts: true });
          return JSON.stringify(current) !== prevJson;
        }
        return false;
      }
      const st = statSync(configPath);
      const mtimeMs = st.mtimeMs || 0;
      const size = st.size || 0;
      if (mtimeMs === lastMtimeMs && size === lastSize) return false;
      const rawText = readFileSync(configPath, 'utf8');
      if (rawText.length > 512 * 1024) return false;
      const parsed = JSON.parse(rawText);
      const next = normalizeConfig(parsed, DEFAULT_CONFIG, { replaceModelEfforts: true });
      const changed = JSON.stringify(next) !== JSON.stringify(current);
      current = next;
      lastMtimeMs = mtimeMs;
      lastSize = size;
      return changed;
    } catch {
      return false;
    }
  }

  function persist() {
    try {
      atomicWriteJson(configPath, current);
      try {
        const st = statSync(configPath);
        lastMtimeMs = st.mtimeMs || 0;
        lastSize = st.size || 0;
      } catch {}
      return true;
    } catch {
      return false;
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
    if (!current.persistentMode || !(current.persistentActivatedAt > 0)) {
      return { activeSessions: 0, totalRounds: 0, lastRoundAt: null };
    }
    try {
      if (!existsSync(persistentSessionsPath)) return { activeSessions: 0, totalRounds: 0, lastRoundAt: null };
      const raw = readFileSync(persistentSessionsPath, 'utf8');
      if (raw.length > 512 * 1024) return { activeSessions: 0, totalRounds: 0, lastRoundAt: null };
      const data = JSON.parse(raw);
      const rawSessions = data && data.sessions && typeof data.sessions === 'object' && !Array.isArray(data.sessions)
        ? data.sessions
        : null;
      if (!rawSessions) return { activeSessions: 0, totalRounds: 0, lastRoundAt: null };
      const sessions = Object.values(rawSessions);
      let totalRounds = 0;
      let activeSessions = 0;
      let lastRoundAt = null;
      for (const s of sessions) {
        if (!s || typeof s !== 'object') continue;
        if (Number(s.activationId) !== current.persistentActivatedAt || s.cancelled) continue;
        const rounds = Number(s.rounds || 0);
        if (rounds > 0) {
          totalRounds += rounds;
          activeSessions += 1;
          if (typeof s.lastRoundAt === 'string' && (!lastRoundAt || s.lastRoundAt > lastRoundAt)) {
            lastRoundAt = s.lastRoundAt;
          }
        }
      }
      return { activeSessions, totalRounds, lastRoundAt };
    } catch {
      return { activeSessions: 0, totalRounds: 0, lastRoundAt: null };
    }
  }

  function getClientConfig() {
    const cfg = get();
    return {
      ...cfg,
      effectiveLanguage: resolveEffectiveLanguage(cfg.language, home, env),
      version: PLUGIN_VERSION,
    };
  }

  function update(patch = {}) {
    reloadIfChanged();
    if (patch && patch.reset === true) {
      current = normalizeConfig(DEFAULT_CONFIG, DEFAULT_CONFIG, { replaceModelEfforts: true });
    } else {
      current = normalizeConfig(patch, current, { replaceModelEfforts: patch?.modelEfforts !== undefined });
    }
    persist();
    return getClientConfig();
  }

  function setModelEffort(modelBase, effortId) {
    reloadIfChanged();
    const key = typeof modelBase === 'string' ? modelBase.trim().slice(0, 120) : '';
    const val = sanitizeEffortKey(effortId);
    if (!key || FORBIDDEN_KEYS.has(key) || !val) return getClientConfig();
    current = normalizeConfig({
      modelEfforts: {
        ...current.modelEfforts,
        [key]: val,
      },
    }, current, { replaceModelEfforts: true });
    persist();
    return getClientConfig();
  }

  function writeRuntime(info) {
    try {
      atomicWriteJson(runtimePath, {
        ...info,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Ignore non-fatal runtime telemetry write errors
    }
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
    update,
    setModelEffort,
    writeRuntime,
  };
}
