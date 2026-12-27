import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, watch } from 'node:fs';
import http from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PAYLOAD_PATH = join(__dirname, '..', 'sidecars', 'codex-slider', 'payload.js');
export const BRIDGE_NAME = '__ptmodCodexSliderBridge';

const LOOPBACK_PAGE_RE = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+(?:\/|$)/i;
const LOOPBACK_WS_RE = /^ws:\/\/(127\.0\.0\.1|localhost|\[::1\]):(\d+)\/devtools\//i;
const BLOCKED_SCHEME_RE = /^(devtools|chrome|chrome-extension|edge|brave|about|data|vscode-webview):/i;
const MAX_CDP_LIST_BYTES = 4 * 1024 * 1024;
const MAX_BINDING_PAYLOAD_CHARS = 16384;
const MAX_PROBE_BACKOFF_ENTRIES = 64;
const DEFAULT_NON_EDITOR_BACKOFF_MS = 20_000;
const SHUTDOWN_EVAL_TIMEOUT_MS = 1500;
const WATCH_DEBOUNCE_MS = 120;
const IPV6_RETRY_CODES = new Set(['ECONNREFUSED', 'EADDRNOTAVAIL', 'ENETUNREACH', 'EHOSTUNREACH']);

export function resolveDevToolsPortCandidates({
  env = process.env,
  platform = process.platform,
  homeDir = homedir(),
} = {}) {
  const out = [];
  const explicitFile = String(env?.ANTIGRAVITY_CDP_PORT_FILE || env?.ANTIGRAVITY_DEVTOOLS_PORT_FILE || '').trim();
  if (explicitFile) out.push(explicitFile);

  const userDataDir = String(env?.ANTIGRAVITY_USER_DATA_DIR || '').trim();
  if (userDataDir) out.push(join(userDataDir, 'DevToolsActivePort'));

  if (platform === 'win32') {
    const appData = env?.APPDATA || join(homeDir, 'AppData', 'Roaming');
    const localAppData = env?.LOCALAPPDATA || join(homeDir, 'AppData', 'Local');
    out.push(
      join(appData, 'Antigravity', 'DevToolsActivePort'),
      join(localAppData, 'Antigravity', 'DevToolsActivePort')
    );
  } else if (platform === 'darwin') {
    out.push(join(homeDir, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
  } else {
    const xdg = env?.XDG_CONFIG_HOME || join(homeDir, '.config');
    out.push(join(xdg, 'Antigravity', 'DevToolsActivePort'));
  }

  return [...new Set(out)];
}

export function parseDevToolsPortFile(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  const firstLine = rawText.split(/\r?\n/, 1)[0].trim();
  if (!/^\d+$/.test(firstLine)) return null;
  const port = Number(firstLine);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

/**
 * Collects all unique valid DevTools ports ordered by newest file mtime first,
 * so a stale crashed DevToolsActivePort file never permanently shadows a live one.
 */
export function findCandidateDevToolsPorts(opts = {}) {
  const candidates = resolveDevToolsPortCandidates(opts);
  const found = [];
  for (const filePath of candidates) {
    try {
      if (!existsSync(filePath)) continue;
      const port = parseDevToolsPortFile(readFileSync(filePath, 'utf8'));
      if (!port) continue;
      let mtimeMs = 0;
      try { mtimeMs = statSync(filePath).mtimeMs || 0; } catch {}
      found.push({ port, mtimeMs });
    } catch {
      // Skip unreadable candidate
    }
  }
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const unique = [];
  for (const item of found) {
    if (!unique.includes(item.port)) unique.push(item.port);
  }
  return unique;
}

export function findActiveDevToolsPort(opts = {}) {
  return findCandidateDevToolsPorts(opts)[0] ?? null;
}

export function isAntigravityMainPageTarget(target, { expectedPort = null } = {}) {
  if (!target || typeof target !== 'object') return false;
  if (target.type !== 'page') return false;
  const url = typeof target.url === 'string' ? target.url.trim() : '';
  const wsUrl = typeof target.webSocketDebuggerUrl === 'string' ? target.webSocketDebuggerUrl.trim() : '';
  if (!url || !wsUrl) return false;
  if (BLOCKED_SCHEME_RE.test(url)) return false;
  if (!LOOPBACK_PAGE_RE.test(url)) return false;
  const wsMatch = LOOPBACK_WS_RE.exec(wsUrl);
  if (!wsMatch) return false;
  if (expectedPort !== null && expectedPort !== undefined) {
    if (Number(wsMatch[2]) !== Number(expectedPort)) return false;
  }
  return true;
}

export function computeBundleVersion(source) {
  return createHash('sha256').update(String(source || ''), 'utf8').digest('hex').slice(0, 16);
}

function fetchJsonList(host, cdpPort, { httpModule = http, timeoutMs = 2000 } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let req = null;
    const deadline = setTimeout(() => {
      const err = new Error('CDP /json/list timeout');
      err.code = 'ETIMEDOUT';
      req?.destroy?.(err);
      done(err);
    }, timeoutMs);
    deadline.unref?.();

    const done = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      if (err) reject(err);
      else resolve(val);
    };

    try {
      const targetUrl = host === '[::1]'
        ? `http://[::1]:${cdpPort}/json/list`
        : `http://127.0.0.1:${cdpPort}/json/list`;
      req = httpModule.get(targetUrl, res => {
        if (res.statusCode !== 200) {
          res.resume();
          done(new Error(`CDP HTTP ${res.statusCode}`));
          return;
        }
        let text = '';
        let totalBytes = 0;
        res.setEncoding('utf8');
        res.on('data', chunk => {
          if (settled) return;
          totalBytes += Buffer.byteLength(chunk, 'utf8');
          if (totalBytes > MAX_CDP_LIST_BYTES) {
            req?.destroy?.();
            res.resume?.();
            done(new Error('CDP /json/list response too large'));
            return;
          }
          text += chunk;
        });
        res.on('end', () => done(null, text));
        res.on('error', err => done(err));
      });
      req.setTimeout?.(timeoutMs, () => {
        const err = new Error('CDP /json/list timeout');
        err.code = 'ETIMEDOUT';
        req.destroy?.(err);
        done(err);
      });
      req.on('error', err => done(err));
    } catch (err) {
      done(err);
    }
  });
}

export async function listMainWindowTargets(cdpPort, { httpModule = http, timeoutMs = 2000 } = {}) {
  let body;
  try {
    body = await fetchJsonList('127.0.0.1', cdpPort, { httpModule, timeoutMs });
  } catch (err) {
    if (err && IPV6_RETRY_CODES.has(err.code)) {
      body = await fetchJsonList('[::1]', cdpPort, { httpModule, timeoutMs });
    } else {
      throw err;
    }
  }

  const parsed = JSON.parse(body);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(target => isAntigravityMainPageTarget(target, { expectedPort: cdpPort }));
}

function payloadFileSig(filePath) {
  const st = statSync(filePath);
  return `${st.mtimeMs || 0}:${st.ctimeMs || 0}:${st.size || 0}:${st.ino || 0}`;
}

export function createCdpBridge({
  store,
  env = process.env,
  platform = process.platform,
  homeDir = homedir(),
  httpModule = http,
  WebSocketImpl,
  payloadPath = DEFAULT_PAYLOAD_PATH,
  readPayload,
  pollIntervalMs = 2500,
  cdpTimeoutMs = 3500,
  nonEditorBackoffMs = DEFAULT_NON_EDITOR_BACKOFF_MS,
  enableWatch = true,
  onLog = () => {},
} = {}) {
  const sessions = new Map();
  const probeBackoff = new Map();
  let stopped = false;
  let pollTimer = null;
  let syncing = null;
  let lastLang = '';
  let cachedPayloadSig = '';
  let cachedPayloadSource = '';
  let cachedBundleVersion = '';
  let watcher = null;
  let watchDebounceTimer = null;
  let watcherActive = false;

  const status = {
    running: false,
    cdpPort: null,
    targetCount: 0,
    connectedCount: 0,
    candidatePortCount: 0,
    watcherActive: false,
    bundleVersion: '',
    lastReason: 'idle',
    lastError: null,
    lastSyncAt: null,
  };

  function getWsCtor() {
    return WebSocketImpl || globalThis.WebSocket;
  }

  function loadPayloadCached() {
    if (typeof readPayload === 'function') {
      const source = readPayload();
      const version = computeBundleVersion(source);
      return { source, version };
    }
    const sig = payloadFileSig(payloadPath);
    if (sig === cachedPayloadSig && cachedBundleVersion) {
      return { source: cachedPayloadSource, version: cachedBundleVersion };
    }
    const source = readFileSync(payloadPath, 'utf8');
    const version = computeBundleVersion(source);
    cachedPayloadSig = sig;
    cachedPayloadSource = source;
    cachedBundleVersion = version;
    return { source, version };
  }

  function sendCommand(session, method, params = {}, timeoutOverrideMs = cdpTimeoutMs) {
    return new Promise((resolve, reject) => {
      if (!session.ws || session.ws.readyState !== 1) {
        reject(new Error('CDP WebSocket not open'));
        return;
      }
      const id = ++session.nextId;
      const timer = setTimeout(() => {
        session.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutOverrideMs);
      timer.unref?.();
      session.pending.set(id, { resolve, reject, timer });
      try {
        session.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        session.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  function closeSession(session) {
    if (session.closed) return;
    session.closed = true;
    for (const entry of session.pending.values()) clearTimeout(entry.timer);
    session.pending.clear();
    sessions.delete(session.id);
    try { session.ws?.close(); } catch {}
    status.connectedCount = sessions.size;
  }

  function closeAllSessions() {
    for (const session of [...sessions.values()]) closeSession(session);
  }

  function recordProbeBackoff(targetId, url) {
    const key = `${targetId}\0${url}`;
    probeBackoff.set(key, Date.now() + nonEditorBackoffMs);
    if (probeBackoff.size > MAX_PROBE_BACKOFF_ENTRIES) {
      const now = Date.now();
      for (const [k, exp] of probeBackoff) {
        if (exp <= now) probeBackoff.delete(k);
      }
      while (probeBackoff.size > MAX_PROBE_BACKOFF_ENTRIES) {
        const firstKey = probeBackoff.keys().next().value;
        probeBackoff.delete(firstKey);
      }
    }
  }

  function isProbeBackedOff(targetId, url) {
    const key = `${targetId}\0${url}`;
    const exp = probeBackoff.get(key);
    if (!exp) return false;
    if (exp <= Date.now()) {
      probeBackoff.delete(key);
      return false;
    }
    return true;
  }

  function clearProbeBackoffForTarget(targetId) {
    const prefix = `${targetId}\0`;
    for (const k of probeBackoff.keys()) {
      if (k.startsWith(prefix)) probeBackoff.delete(k);
    }
  }

  async function pushConfigToSession(session) {
    if (!store || session.closed) return;
    const cfgJson = JSON.stringify(store.getClientConfig());
    try {
      await sendCommand(session, 'Runtime.evaluate', {
        expression: `globalThis.__ptmodCodexEffortSlider?.applyConfig?.(${cfgJson}, false);`,
        returnByValue: false,
      });
    } catch {
      // Window may be navigating
    }
  }

  function broadcastConfig() {
    for (const session of sessions.values()) void pushConfigToSession(session);
  }

  function handleBindingPayload(rawPayload) {
    if (!store || typeof rawPayload !== 'string' || rawPayload.length > MAX_BINDING_PAYLOAD_CHARS) return;
    let msg;
    try { msg = JSON.parse(rawPayload); } catch { return; }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
    if (!msg.payload || typeof msg.payload !== 'object' || Array.isArray(msg.payload)) return;

    try {
      if (msg.action === 'saveSettings') {
        store.update(msg.payload, { throwOnPersistError: true });
        broadcastConfig();
      } else if (msg.action === 'setModelEffort') {
        store.setModelEffort(msg.payload.base, msg.payload.effortId, { throwOnPersistError: true });
        broadcastConfig();
      }
    } catch (err) {
      const message = err?.message || String(err);
      status.lastError = message;
      onLog(`Binding persist failed (${msg.action}): ${message}`);
    }
  }

  async function injectPayloadIntoSession(session, payloadSource, bundleVersion) {
    const cfg = store ? store.getClientConfig() : { enabled: true };
    const expr = `(() => {
      if (document.readyState === 'loading' || !document.body) return { alive: false, deferred: true };
      try { globalThis.__ptmodCodexEffortSlider?.dispose?.(); } catch {}
      globalThis.__ptmodCodexEffortSliderBoot = ${JSON.stringify({ bundleVersion, initialConfig: cfg })};
      ${payloadSource}
      return {
        alive: Boolean(globalThis.__ptmodCodexEffortSlider?.ensureAlive?.()),
        version: String(globalThis.__ptmodCodexEffortSlider?.bundleVersion || '')
      };
    })()`;
    const res = await sendCommand(session, 'Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
    });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Renderer injection exception');
    }
    if (res?.result?.value?.alive) {
      session.bundleVersion = bundleVersion;
    }
    return res?.result?.value || null;
  }

  async function attachTarget(target, payloadSource, bundleVersion) {
    const WS = getWsCtor();
    if (typeof WS !== 'function') throw new Error('WebSocket unavailable');

    const ws = new WS(target.webSocketDebuggerUrl);
    const session = {
      id: target.id || target.webSocketDebuggerUrl,
      url: target.url,
      title: target.title || '',
      ws,
      nextId: 0,
      pending: new Map(),
      bundleVersion: '',
      closed: false,
    };
    sessions.set(session.id, session);

    const onMsg = ev => {
      let data;
      try { data = JSON.parse(typeof ev?.data === 'string' ? ev.data : String(ev?.data ?? '')); } catch { return; }
      if (data.id && session.pending.has(data.id)) {
        const entry = session.pending.get(data.id);
        clearTimeout(entry.timer);
        session.pending.delete(data.id);
        if (data.error) entry.reject(new Error(data.error.message || 'CDP error'));
        else entry.resolve(data.result);
        return;
      }
      if (data.method === 'Runtime.bindingCalled' && data.params?.name === BRIDGE_NAME) {
        handleBindingPayload(data.params.payload);
      }
    };

    let openResolve = null;
    let openReject = null;
    let openSettled = false;
    const settleOpen = (err) => {
      if (openSettled) return;
      openSettled = true;
      if (err) openReject?.(err);
      else openResolve?.();
    };

    const onOpen = () => settleOpen(null);
    const onError = () => {
      settleOpen(new Error('CDP WS open failed'));
      closeSession(session);
    };
    const onClose = () => {
      settleOpen(new Error('CDP WS closed before open'));
      closeSession(session);
    };

    if (typeof ws.addEventListener === 'function') {
      ws.addEventListener('open', onOpen, { once: true });
      ws.addEventListener('message', onMsg);
      ws.addEventListener('close', onClose);
      ws.addEventListener('error', onError);
    } else {
      ws.onopen = onOpen;
      ws.onmessage = onMsg;
      ws.onclose = onClose;
      ws.onerror = onError;
    }

    try {
      await new Promise((resolve, reject) => {
        openResolve = resolve;
        openReject = reject;
        if (ws.readyState === 1) {
          settleOpen(null);
          return;
        }
        if (ws.readyState === 2 || ws.readyState === 3) {
          settleOpen(new Error('CDP WS closed before open'));
          return;
        }
        const t = setTimeout(() => settleOpen(new Error('CDP WS open timeout')), cdpTimeoutMs);
        t.unref?.();
        const prevResolve = openResolve;
        const prevReject = openReject;
        openResolve = () => { clearTimeout(t); prevResolve(); };
        openReject = err => { clearTimeout(t); prevReject(err); };
      });

      const probe = await sendCommand(session, 'Runtime.evaluate', {
        returnByValue: true,
        expression: `Boolean(document.readyState !== 'loading' && document.body && (document.querySelector('[data-testid="model-selector-trigger"]') || document.querySelector('[data-testid="conversation-list-sidebar"]') || globalThis.__agyNativeAdapter))`,
      });
      if (!probe?.result?.value) {
        recordProbeBackoff(session.id, session.url);
        closeSession(session);
        return false;
      }

      clearProbeBackoffForTarget(session.id);
      await sendCommand(session, 'Runtime.enable');
      await sendCommand(session, 'Runtime.addBinding', { name: BRIDGE_NAME });
      const res = await injectPayloadIntoSession(session, payloadSource, bundleVersion);
      if (!res?.alive) {
        closeSession(session);
        return false;
      }
      status.connectedCount = sessions.size;
      onLog(`Attached to window: ${session.title || session.id}`);
      return true;
    } catch (err) {
      closeSession(session);
      throw err;
    }
  }

  function closeWatcher() {
    if (watchDebounceTimer) {
      clearTimeout(watchDebounceTimer);
      watchDebounceTimer = null;
    }
    if (watcher) {
      try { watcher.close(); } catch {}
      watcher = null;
    }
    watcherActive = false;
    status.watcherActive = false;
  }

  function ensureWatcher() {
    if (!enableWatch || stopped || watcher || !store?.dataDir) return;
    if (!existsSync(store.dataDir)) return;
    try {
      const w = watch(store.dataDir, (_eventType, filename) => {
        if (stopped) return;
        const name = filename ? String(filename) : '';
        if (name && name !== 'settings.json' && name !== 'persistent-sessions.json') return;
        if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
        watchDebounceTimer = setTimeout(() => {
          watchDebounceTimer = null;
          if (stopped) return;
          if (name === 'settings.json' || !name) {
            const changed = typeof store.reloadIfChanged === 'function' ? store.reloadIfChanged() : false;
            if (changed) broadcastConfig();
          }
          void syncAllWindows().catch(() => {});
        }, WATCH_DEBOUNCE_MS);
        watchDebounceTimer.unref?.();
      });
      w.on?.('error', () => {
        closeWatcher();
      });
      w.unref?.();
      watcher = w;
      watcherActive = true;
      status.watcherActive = true;
    } catch {
      watcherActive = false;
      status.watcherActive = false;
    }
  }

  async function syncOnce({ forceReinject = false } = {}) {
    if (stopped) return { ok: false, reason: 'stopped' };
    ensureWatcher();

    let payloadSource;
    let bundleVersion;
    try {
      const loaded = loadPayloadCached();
      payloadSource = loaded.source;
      bundleVersion = loaded.version;
    } catch (err) {
      status.lastReason = 'payload_missing';
      status.lastError = err?.message || String(err);
      status.lastSyncAt = new Date().toISOString();
      return { ok: false, reason: 'payload_missing', error: status.lastError };
    }

    status.bundleVersion = bundleVersion;

    if (store) {
      const diskChanged = typeof store.reloadIfChanged === 'function' ? store.reloadIfChanged() : false;
      const lang = store.getClientConfig().effectiveLanguage;
      if (diskChanged || (lastLang && lang !== lastLang)) broadcastConfig();
      lastLang = lang;
    }

    const candidatePorts = findCandidateDevToolsPorts({ env, platform, homeDir });
    status.candidatePortCount = candidatePorts.length;
    if (candidatePorts.length === 0) {
      closeAllSessions();
      status.cdpPort = null;
      status.targetCount = 0;
      status.connectedCount = 0;
      status.lastReason = 'no_devtools_port';
      status.lastError = null;
      status.lastSyncAt = new Date().toISOString();
      return { ok: false, reason: 'no_devtools_port' };
    }

    let cdpPort = null;
    let targets = null;
    let fallbackPort = null;
    let fallbackTargets = null;
    let lastPortErr = null;
    for (const port of candidatePorts) {
      try {
        const list = await listMainWindowTargets(port, { httpModule, timeoutMs: cdpTimeoutMs });
        if (list.length > 0) {
          cdpPort = port;
          targets = list;
          break;
        }
        if (fallbackPort === null) {
          fallbackPort = port;
          fallbackTargets = list;
        }
      } catch (err) {
        lastPortErr = err?.message || String(err);
      }
    }

    if (cdpPort === null && fallbackPort !== null) {
      cdpPort = fallbackPort;
      targets = fallbackTargets;
    }

    if (!cdpPort || !Array.isArray(targets)) {
      closeAllSessions();
      status.cdpPort = candidatePorts[0];
      status.targetCount = 0;
      status.connectedCount = 0;
      status.lastReason = 'cdp_unreachable';
      status.lastError = lastPortErr;
      status.lastSyncAt = new Date().toISOString();
      return { ok: false, reason: 'cdp_unreachable', error: lastPortErr };
    }

    status.cdpPort = cdpPort;
    status.targetCount = targets.length;
    const liveIds = new Set(targets.map(t => t.id || t.webSocketDebuggerUrl));
    for (const [id, session] of sessions) {
      if (!liveIds.has(id)) {
        closeSession(session);
        clearProbeBackoffForTarget(id);
      }
    }

    let injected = 0;
    let lastErr = null;
    for (const target of targets) {
      const id = target.id || target.webSocketDebuggerUrl;
      const existing = sessions.get(id);
      try {
        if (existing) {
          const probe = await sendCommand(existing, 'Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const ready = document.readyState !== 'loading' && Boolean(document.body);
              const c = globalThis.__ptmodCodexEffortSlider;
              return { ready, alive: Boolean(ready && c && c.ensureAlive && c.ensureAlive()), version: String(c?.bundleVersion || '') };
            })()`,
          });
          const val = probe?.result?.value;
          if (!val?.ready) continue; // Defer cleanly during mid-navigation reload
          if (!forceReinject && val.alive === true && val.version === bundleVersion) continue;
          const res = await injectPayloadIntoSession(existing, payloadSource, bundleVersion);
          if (res?.alive) injected += 1;
        } else {
          if (!forceReinject && isProbeBackedOff(id, target.url)) continue;
          const attached = await attachTarget(target, payloadSource, bundleVersion);
          if (attached) injected += 1;
        }
      } catch (err) {
        lastErr = err?.message || String(err);
        if (existing) {
          // Drop wedged/timed-out sessions so the next sync cleanly re-attaches
          closeSession(existing);
        }
      }
    }

    status.connectedCount = sessions.size;
    status.lastReason = lastErr && sessions.size === 0 ? 'eval_failed' : 'synced';
    status.lastError = lastErr;
    status.lastSyncAt = new Date().toISOString();
    return {
      ok: sessions.size > 0 || !lastErr,
      reason: status.lastReason,
      cdpPort,
      targets: targets.length,
      connected: sessions.size,
      injected,
      bundleVersion,
      error: lastErr,
    };
  }

  async function syncAllWindows(opts = {}) {
    if (syncing) return syncing;
    syncing = syncOnce(opts).finally(() => { syncing = null; });
    return syncing;
  }

  function scheduleNext() {
    if (stopped) return;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(() => {
      pollTimer = null;
      syncAllWindows().catch(() => {}).finally(() => scheduleNext());
    }, pollIntervalMs);
    pollTimer.unref?.();
  }

  function start() {
    if (status.running && !stopped) return;
    stopped = false;
    status.running = true;
    ensureWatcher();
    syncAllWindows().catch(() => {}).finally(() => scheduleNext());
  }

  async function stop({ disposeWindows = true } = {}) {
    stopped = true;
    status.running = false;
    closeWatcher();
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
    if (syncing) await syncing.catch(() => {});

    const list = [...sessions.values()];
    let disposedCount = 0;
    const evalTimeout = Math.min(cdpTimeoutMs, SHUTDOWN_EVAL_TIMEOUT_MS);
    if (disposeWindows && list.length > 0) {
      const results = await Promise.allSettled(list.map(async session => {
        await sendCommand(session, 'Runtime.removeBinding', { name: BRIDGE_NAME }, evalTimeout).catch(() => {});
        await sendCommand(session, 'Runtime.evaluate', {
          expression: 'globalThis.__ptmodCodexEffortSlider?.dispose?.(); delete globalThis.__ptmodCodexEffortSlider; delete globalThis.__ptmodCodexEffortSliderBoot; delete globalThis.__ptmodCodexEffortSliderModule;',
          returnByValue: false,
        }, evalTimeout);
      }));
      for (const r of results) {
        if (r.status === 'fulfilled') disposedCount += 1;
      }
    }
    for (const session of list) closeSession(session);
    probeBackoff.clear();
    status.connectedCount = 0;
    status.lastReason = 'stopped';
    return { stopped: true, disposed: disposedCount };
  }

  return {
    start,
    stop,
    syncAllWindows,
    broadcastConfig,
    getStatus: () => ({ ...status, connectedCount: sessions.size, watcherActive }),
    connectedCount: () => sessions.size,
  };
}
