import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  computeBundleVersion,
  createCdpBridge,
  findCandidateDevToolsPorts,
  isAntigravityMainPageTarget,
  listMainWindowTargets,
  parseDevToolsPortFile,
} from '../lib/cdp-bridge.mjs';
import { createConfigStore, detectPowertoolsLanguage, normalizeConfig } from '../lib/store.mjs';
import { isLocalRequestAllowed, startWebUi } from '../lib/web-ui.mjs';

test('store normalizes settings, persists atomically, clears modelEfforts on reset, and handles Persistent Mode', () => {
  const tmpHome = mkdtempSync(join(tmpdir(), 'ptmod-ces-test-'));
  try {
    const ptDir = join(tmpHome, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
    mkdirSync(ptDir, { recursive: true });
    writeFileSync(join(ptDir, 'settings.json'), JSON.stringify({ language: 'zh-CN' }), 'utf8');

    assert.equal(detectPowertoolsLanguage(tmpHome), 'zh-CN');

    const store = createConfigStore({ home: tmpHome });
    const init = store.getClientConfig();
    assert.equal(init.enabled, true);
    assert.equal(init.enablePersistentMode, true);
    assert.equal(init.persistentMode, false);
    assert.equal(init.effectiveLanguage, 'zh-CN');

    store.update({ entryMode: 'model-first', motion: 'fast', reachedTicks: 'invalid-ignored', persistentMode: true });
    store.setModelEffort('Gemini Neon', 'xhigh');

    const reloaded = createConfigStore({ home: tmpHome });
    assert.equal(reloaded.get().entryMode, 'model-first');
    assert.equal(reloaded.get().motion, 'fast');
    assert.equal(reloaded.get().reachedTicks, 'codex');
    assert.equal(reloaded.get().persistentMode, true);
    assert.ok(reloaded.get().persistentActivatedAt > 0);
    assert.equal(reloaded.get().modelEfforts['Gemini Neon'], 'xhigh');

    // Reset truly clears modelEfforts and disarms persistentMode
    reloaded.update({ reset: true });
    assert.equal(reloaded.get().persistentMode, false);
    assert.equal(reloaded.get().persistentActivatedAt, 0);
    assert.deepEqual(reloaded.get().modelEfforts, {});

    // Disabling Persistent Mode entry also disarms persistentMode
    reloaded.update({ persistentMode: true });
    assert.equal(reloaded.get().persistentMode, true);
    reloaded.update({ enablePersistentMode: false });
    assert.equal(reloaded.get().persistentMode, false);

    const normalized = normalizeConfig({ enabled: 'nope', language: 'fr', persistentMaxRounds: 9999 });
    assert.equal(normalized.enabled, true);
    assert.equal(normalized.language, 'auto');
    assert.equal(normalized.persistentMaxRounds, 0);

    // Prototype-polluting keys must be ignored and never pollute Object.prototype
    const evilEfforts = JSON.parse('{"__proto__":"high","constructor":"low","prototype":"medium","Gemini Neon":"xhigh"}');
    const cleanProto = normalizeConfig({ modelEfforts: evilEfforts });
    assert.equal(Object.hasOwn(cleanProto.modelEfforts, '__proto__'), false);
    assert.equal(Object.hasOwn(cleanProto.modelEfforts, 'constructor'), false);
    assert.equal(Object.hasOwn(cleanProto.modelEfforts, 'prototype'), false);
    assert.equal(cleanProto.modelEfforts['Gemini Neon'], 'xhigh');
    reloaded.setModelEffort('__proto__', 'high');
    assert.equal(Object.hasOwn(reloaded.get().modelEfforts, '__proto__'), false);

    // External on-disk settings.json disarm is picked up without being clobbered by subsequent updates
    reloaded.update({ enablePersistentMode: true, persistentMode: true });
    assert.equal(reloaded.get().persistentMode, true);
    const onDisk = JSON.parse(readFileSync(reloaded.configPath, 'utf8'));
    onDisk.persistentMode = false;
    onDisk.persistentActivatedAt = 0;
    writeFileSync(reloaded.configPath, JSON.stringify(onDisk, null, 2), 'utf8');
    const future = new Date(Date.now() + 5000);
    utimesSync(reloaded.configPath, future, future);
    assert.equal(reloaded.reloadIfChanged(), true);
    assert.equal(reloaded.get().persistentMode, false);
    // Subsequent unrelated toggle preserves external persistentMode: false
    reloaded.update({ showSparkles: false });
    assert.equal(reloaded.get().persistentMode, false);
    assert.equal(reloaded.get().showSparkles, false);

    // getPersistentStats filters strictly to current activationId & non-cancelled sessions
    reloaded.update({ persistentMode: true, persistentActivatedAt: 77777 });
    writeFileSync(reloaded.persistentSessionsPath, JSON.stringify({
      v: 1,
      sessions: {
        oldRun: { activationId: 11111, rounds: 9, cancelled: false, lastRoundAt: '2026-12-26T00:00:00.000Z' },
        cancelledRun: { activationId: 77777, rounds: 4, cancelled: true, lastRoundAt: '2026-12-27T01:00:00.000Z' },
        activeRun: { activationId: 77777, rounds: 2, cancelled: false, lastRoundAt: '2026-12-27T02:00:00.000Z' },
      },
    }), 'utf8');
    const stats = reloaded.getPersistentStats();
    assert.equal(stats.activeSessions, 1);
    assert.equal(stats.totalRounds, 2);
    assert.equal(stats.lastRoundAt, '2026-12-27T02:00:00.000Z');
    // Disarmed -> 0 active stats
    reloaded.update({ persistentMode: false });
    assert.equal(reloaded.getPersistentStats().totalRounds, 0);
  } finally {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('CDP target filtering accepts BOTH http and https loopback and blocks devtools/webviews/external', () => {
  assert.equal(parseDevToolsPortFile('9222\n/devtools/browser/abc'), 9222);
  assert.equal(parseDevToolsPortFile('not-a-port'), null);

  assert.equal(isAntigravityMainPageTarget({
    type: 'page',
    url: 'http://127.0.0.1:41234/c/abc',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/1',
  }), true);
  assert.equal(isAntigravityMainPageTarget({
    type: 'page',
    url: 'https://127.0.0.1:41234/',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/2',
  }), true);
  assert.equal(isAntigravityMainPageTarget({
    type: 'page',
    url: 'devtools://devtools/bundled/inspector.html',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/3',
  }), false);
  assert.equal(isAntigravityMainPageTarget({
    type: 'page',
    url: 'vscode-webview://abc/index.html',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/4',
  }), false);
  assert.equal(isAntigravityMainPageTarget({
    type: 'page',
    url: 'https://evil.example.com/',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/5',
  }), false);
});

test('CDP port discovery sorts newest mtime first and falls back if stale port fails', () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'ptmod-ports-test-'));
  try {
    const roaming = join(tmpDir, 'Roaming', 'Antigravity');
    const local = join(tmpDir, 'Local', 'Antigravity');
    mkdirSync(roaming, { recursive: true });
    mkdirSync(local, { recursive: true });
    const fOld = join(roaming, 'DevToolsActivePort');
    const fNew = join(local, 'DevToolsActivePort');
    writeFileSync(fOld, '9111\n', 'utf8');
    writeFileSync(fNew, '9222\n', 'utf8');
    const oldTime = new Date(Date.now() - 60_000);
    const newTime = new Date();
    utimesSync(fOld, oldTime, oldTime);
    utimesSync(fNew, newTime, newTime);

    const ports = findCandidateDevToolsPorts({
      platform: 'win32',
      homeDir: tmpDir,
      env: { APPDATA: join(tmpDir, 'Roaming'), LOCALAPPDATA: join(tmpDir, 'Local') },
    });
    assert.deepEqual(ports, [9222, 9111]);

    // macOS (darwin) port discovery: ~/Library/Application Support/Antigravity/DevToolsActivePort
    const macDir = join(tmpDir, 'Library', 'Application Support', 'Antigravity');
    mkdirSync(macDir, { recursive: true });
    writeFileSync(join(macDir, 'DevToolsActivePort'), '9444\n/devtools/browser/mac\n', 'utf8');
    const macPorts = findCandidateDevToolsPorts({
      platform: 'darwin',
      homeDir: tmpDir,
      env: {},
    });
    assert.deepEqual(macPorts, [9444]);

    // Linux port discovery: $XDG_CONFIG_HOME/Antigravity/DevToolsActivePort
    const linuxXdg = join(tmpDir, 'xdg');
    const linuxDir = join(linuxXdg, 'Antigravity');
    mkdirSync(linuxDir, { recursive: true });
    writeFileSync(join(linuxDir, 'DevToolsActivePort'), '9555\n/devtools/browser/linux\n', 'utf8');
    const linuxPorts = findCandidateDevToolsPorts({
      platform: 'linux',
      homeDir: tmpDir,
      env: { XDG_CONFIG_HOME: linuxXdg },
    });
    assert.deepEqual(linuxPorts, [9555]);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CDP bridge attaches, injects, tracks SHA-256 version, handles Runtime.bindingCalled, and disposes cleanly', async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'ptmod-cdp-test-'));
  const portFile = join(tmpDir, 'DevToolsActivePort');
  writeFileSync(portFile, '9333\n/devtools/browser/test\n', 'utf8');

  const evaluated = [];
  let wsInstance = null;
  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      this._listeners = new Map();
      wsInstance = this;
      queueMicrotask(() => this._emit('open', {}));
    }
    addEventListener(type, fn, opts) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push({ fn, once: Boolean(opts?.once) });
    }
    _emit(type, ev) {
      const list = this._listeners.get(type) || [];
      this._listeners.set(type, list.filter(item => !item.once));
      for (const item of list) item.fn(ev);
    }
    send(raw) {
      const msg = JSON.parse(raw);
      evaluated.push(msg);
      let result = {};
      if (msg.method === 'Runtime.evaluate') {
        const expr = msg.params?.expression || '';
        if (expr.includes('document.readyState') && expr.includes('conversation-list-sidebar')) {
          result = { result: { value: true } };
        } else if (expr.includes('ensureAlive')) {
          result = { result: { value: { alive: true, version: computeBundleVersion('/* payload v1 */') } } };
        }
      }
      queueMicrotask(() => this._emit('message', { data: JSON.stringify({ id: msg.id, result }) }));
    }
    close() { this.readyState = 3; }
  }

  const mockHttp = {
    get(_url, cb) {
      const res = {
        statusCode: 200,
        setEncoding() {},
        on(ev, fn) {
          if (ev === 'data') fn(JSON.stringify([{
            id: 'win-1',
            type: 'page',
            title: 'Antigravity',
            url: 'http://127.0.0.1:51111/c/123',
            webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/win-1',
          }]));
          if (ev === 'end') fn();
        },
      };
      queueMicrotask(() => cb(res));
      return { setTimeout() {}, on() {} };
    },
  };

  try {
    const store = createConfigStore({ home: tmpDir });
    const bridge = createCdpBridge({
      store,
      env: { ANTIGRAVITY_CDP_PORT_FILE: portFile },
      httpModule: mockHttp,
      WebSocketImpl: MockWebSocket,
      readPayload: () => '/* payload v1 */',
    });

    const first = await bridge.syncAllWindows();
    assert.equal(first.ok, true);
    assert.equal(first.connected, 1);
    assert.equal(first.injected, 1);

    // Binding event updates store granularly without clobbering other fields
    wsInstance._emit('message', {
      data: JSON.stringify({
        method: 'Runtime.bindingCalled',
        params: {
          name: '__ptmodCodexSliderBridge',
          payload: JSON.stringify({ action: 'saveSettings', payload: { persistentMode: true } }),
        },
      }),
    });
    assert.equal(store.get().persistentMode, true);

    // Oversized binding payload (>16384 chars) is ignored safely
    wsInstance._emit('message', {
      data: JSON.stringify({
        method: 'Runtime.bindingCalled',
        params: {
          name: '__ptmodCodexSliderBridge',
          payload: JSON.stringify({ action: 'saveSettings', payload: { motion: 'quick', pad: 'x'.repeat(20_000) } }),
        },
      }),
    });
    assert.equal(store.get().motion, 'full');

    // External on-disk settings.json edit triggers broadcastConfig during syncAllWindows
    const evalCountBefore = evaluated.length;
    const diskCfg = JSON.parse(readFileSync(store.configPath, 'utf8'));
    diskCfg.persistentMode = false;
    diskCfg.persistentActivatedAt = 0;
    writeFileSync(store.configPath, JSON.stringify(diskCfg, null, 2), 'utf8');
    const future = new Date(Date.now() + 5000);
    utimesSync(store.configPath, future, future);

    const second = await bridge.syncAllWindows();
    assert.equal(second.injected, 0);
    assert.equal(store.get().persistentMode, false);
    assert.ok(
      evaluated.slice(evalCountBefore).some(m => m.method === 'Runtime.evaluate' && String(m.params?.expression).includes('applyConfig')),
      'External settings.json change must broadcast updated config to connected windows'
    );

    const stopped = await bridge.stop({ disposeWindows: true });
    assert.equal(stopped.stopped, true);
    assert.equal(stopped.disposed, 1);
    assert.ok(evaluated.some(m =>
      m.method === 'Runtime.evaluate' &&
      String(m.params?.expression).includes('dispose') &&
      String(m.params?.expression).includes('__ptmodCodexEffortSliderModule')
    ));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CDP /json/list rejects responses exceeding 4 MiB cap', async () => {
  const bigHttp = {
    get(_url, cb) {
      const res = {
        statusCode: 200,
        setEncoding() {},
        resume() {},
        on(ev, fn) {
          if (ev === 'data') fn('x'.repeat(4 * 1024 * 1024 + 64));
          if (ev === 'end') fn();
        },
      };
      queueMicrotask(() => cb(res));
      return { setTimeout() {}, on() {}, destroy() {} };
    },
  };
  await assert.rejects(
    () => listMainWindowTargets(9222, { httpModule: bigHttp }),
    /too large/
  );
});

test('Aux Pane Web UI enforces fail-closed token, never leaks token in /app.js, rejects portless Host and cross-port Sec-Fetch-Site on API', async () => {
  assert.equal(isLocalRequestAllowed({ headers: { host: 'evil.example:5000' } }, 5000), false);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1' } }, 5000), false);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1:5000', origin: 'https://evil.com' } }, 5000), false);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1:5000', origin: 'http://127.0.0.1:9999' } }, 5000), false);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1:5000', 'sec-fetch-site': 'cross-site' } }, 5000), false);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1:5000', 'sec-fetch-site': 'same-site' } }, 5000, { isApi: false }), true);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1:5000', 'sec-fetch-site': 'same-site' } }, 5000, { isApi: true }), false);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1:5000', 'sec-fetch-site': 'same-origin' } }, 5000, { isApi: true }), true);
  assert.equal(isLocalRequestAllowed({ headers: { host: '127.0.0.1:5000', origin: 'http://127.0.0.1:5000' } }, 5000), true);

  const tmpDir = mkdtempSync(join(tmpdir(), 'ptmod-webui-test-'));
  const store = createConfigStore({ home: tmpDir });
  // Empty token MUST fail-closed (auto-generate random 32B hex token)
  const web = await startWebUi({ port: 0, token: '', store });
  try {
    assert.ok(web.token.length >= 64, 'Fail-closed random token must be generated when unset');

    // Root HTML serves strict CSP, preload-safe <main class="shell">, theme tokens, responsive seg-4, and launchTip
    const htmlRes = await fetch(`http://127.0.0.1:${web.port}/`, {
      headers: { 'sec-fetch-site': 'same-site' },
    });
    assert.equal(htmlRes.status, 200);
    assert.ok((htmlRes.headers.get('content-security-policy') || '').includes("script-src 'self'"));
    const htmlBody = await htmlRes.text();
    assert.ok(htmlBody.includes('<main class="shell">'));
    assert.ok(htmlBody.includes('--ui-fg: var(--foreground'));
    assert.ok(htmlBody.includes('id="launchTip"'));
    assert.ok(htmlBody.includes('.seg.seg-4'));

    // /app.js and /preload.js served cleanly, and /app.js NEVER embeds effectiveToken
    const appJsRes = await fetch(`http://127.0.0.1:${web.port}/app.js`, {
      headers: { 'sec-fetch-site': 'same-site' },
    });
    assert.equal(appJsRes.status, 200);
    const appJsBody = await appJsRes.text();
    assert.equal(appJsBody.includes(web.token), false, '/app.js must NEVER leak fail-closed secret token');
    assert.ok(appJsBody.includes('__ANTIGRAVITY_SIDECAR_CONFIG__'), '/app.js must support SafeContentFrame config token');
    assert.ok(appJsBody.includes('__ANTIGRAVITY_SIDECAR_SEARCH__'), '/app.js must support SafeContentFrame search token');
    assert.ok(appJsBody.includes('open -a "Antigravity" --args --remote-debugging-port=0'), '/app.js must include macOS launch tip');
    const preloadRes = await fetch(`http://127.0.0.1:${web.port}/preload.js`);
    assert.equal(preloadRes.status, 200);

    // Query-string token MUST be rejected on /api/*
    const qsAuth = await fetch(`http://127.0.0.1:${web.port}/api/status?token=${web.token}`);
    assert.equal(qsAuth.status, 401);

    // Cross-port Sec-Fetch-Site: same-site MUST be rejected on /api/*
    const sameSiteApi = await fetch(`http://127.0.0.1:${web.port}/api/status`, {
      headers: { 'x-sidecar-token': web.token, 'sec-fetch-site': 'same-site' },
    });
    assert.equal(sameSiteApi.status, 403);

    // Header token succeeds and returns persistentStats + platform
    const okRes = await fetch(`http://127.0.0.1:${web.port}/api/status`, {
      headers: { 'x-sidecar-token': web.token, 'sec-fetch-site': 'same-origin' },
    });
    assert.equal(okRes.status, 200);
    const body = await okRes.json();
    assert.equal(body.id, 'agy-powertools-mods-codex-effort-slider');
    assert.equal(body.platform, process.platform);
    assert.equal(typeof body.persistentStats.totalRounds, 'number');

    // Oversized body rejected with 413
    const bigRes = await fetch(`http://127.0.0.1:${web.port}/api/settings`, {
      method: 'POST',
      headers: { 'x-sidecar-token': web.token, 'content-type': 'application/json' },
      body: JSON.stringify({ pad: 'x'.repeat(20_000) }),
    });
    assert.equal(bigRes.status, 413);

    // Spoofed Host header and port-omitted Host header rejected with 403
    const rawHostCheck = hostHeader => new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1',
        port: web.port,
        path: '/health',
        headers: { Host: hostHeader },
      }, res => { res.resume(); resolve(res.statusCode); });
      req.on('error', reject);
      req.end();
    });
    assert.equal(await rawHostCheck('evil.attacker.local'), 403);
    assert.equal(await rawHostCheck('127.0.0.1'), 403);
  } finally {
    await web.close();
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('normalizeConfig prevents passive activationId split-brain and rejects coercive non-number ints', () => {
  const a = normalizeConfig({ persistentMode: true }, undefined, { now: 1000 });
  const b = normalizeConfig({ persistentMode: true }, undefined, { now: 9000 });
  assert.equal(a.persistentActivatedAt, 1);
  assert.equal(b.persistentActivatedAt, 1);

  const synth = normalizeConfig({ persistentMode: true }, undefined, { synthesizeActivationId: true, now: 4321 });
  assert.equal(synth.persistentActivatedAt, 4321);

  // null / "" / false / true / [] must NOT overwrite persistentMaxRounds or reset persistentActivatedAt
  const base = { persistentMode: true, persistentActivatedAt: 12345, persistentMaxRounds: 15, persistentStrategy: 'strict-verify' };
  for (const bad of [null, '', false, true, [], '10']) {
    const out = normalizeConfig({ persistentMaxRounds: bad, persistentActivatedAt: bad }, base, { synthesizeActivationId: true, now: 99999 });
    assert.equal(out.persistentMaxRounds, 15, `Must ignore coercive persistentMaxRounds=${String(bad)}`);
    assert.equal(out.persistentActivatedAt, 12345, `Must ignore coercive persistentActivatedAt=${String(bad)}`);
  }

  assert.equal(normalizeConfig({ persistentStrategy: 'ui-polish' }).persistentStrategy, 'ui-polish');
  assert.equal(normalizeConfig({ persistentStrategy: 'bogus' }).persistentStrategy, 'recursive');
});

test('store reports corrupt/oversized health, propagates persist errors, manages runtime pid, and mutates persistent sessions safely', async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'ptmod-store-edge-'));
  try {
    const store = createConfigStore({ home: tmpDir });
    mkdirSync(store.dataDir, { recursive: true });

    // Corrupt & oversized settings.json health diagnostics
    writeFileSync(store.configPath, '{broken json', 'utf8');
    assert.equal(store.reloadIfChanged(), false);
    assert.equal(store.getDiagnostics().settingsHealth, 'invalid_json');

    writeFileSync(store.configPath, 'x'.repeat(600 * 1024), 'utf8');
    const bigFuture = new Date(Date.now() + 3000);
    utimesSync(store.configPath, bigFuture, bigFuture);
    assert.equal(store.reloadIfChanged(), false);
    assert.equal(store.getDiagnostics().settingsHealth, 'too_large');

    // Recover cleanly when file is deleted
    rmSync(store.configPath, { force: true });
    assert.equal(store.reloadIfChanged(), false);
    assert.equal(store.getDiagnostics().settingsHealth, 'missing');

    // Persist failure rollback when settings.json path is blocked by a directory
    const blockedHome = mkdtempSync(join(tmpdir(), 'ptmod-store-fail-'));
    try {
      const blockedStore = createConfigStore({ home: blockedHome });
      mkdirSync(blockedStore.configPath, { recursive: true });
      assert.throws(
        () => blockedStore.update({ motion: 'quick' }, { throwOnPersistError: true }),
        err => err?.code === 'PERSIST_FAILED' && err?.statusCode === 500
      );
      assert.equal(blockedStore.get().motion, 'full', 'In-memory state must roll back when persist fails');
      assert.ok(blockedStore.getDiagnostics().lastPersistError);
    } finally {
      rmSync(blockedHome, { recursive: true, force: true });
    }

    // writeRuntime includes pid; clearRuntime removes only matching pid
    assert.equal(store.writeRuntime({ port: 12345 }), true);
    const rt = JSON.parse(readFileSync(store.runtimePath, 'utf8'));
    assert.equal(rt.pid, process.pid);
    writeFileSync(store.runtimePath, JSON.stringify({ ...rt, pid: process.pid + 99999 }), 'utf8');
    assert.equal(store.clearRuntime(), false, 'Must not delete another process runtime.json');
    writeFileSync(store.runtimePath, JSON.stringify(rt), 'utf8');
    assert.equal(store.clearRuntime(), true);

    // Enriched persistentStats + mutatePersistentSession (pause/resume/reset/clear-inactive)
    store.update({ persistentMode: true, persistentActivatedAt: 88888 });
    const longId = 'conversation-identifier-1234567890';
    writeFileSync(store.persistentSessionsPath, JSON.stringify({
      v: 1,
      sessions: {
        [longId]: { activationId: 88888, rounds: 3, injected: true, cancelled: false, paused: false, initialGoal: 'Upgrade Codex barrier physics and self-critique', latestUserNote: 'Verify live on macOS', lastRoundAt: '2026-12-27T01:00:00.000Z', lastStopReason: 'continuing', updatedAtMs: 5000 },
        haltedConv: { activationId: 88888, rounds: 2, injected: true, cancelled: false, paused: false, haltedReason: 'rapid_spin', lastStopReason: 'rapid_spin', updatedAtMs: 4000 },
        cancelledConv: { activationId: 88888, rounds: 1, injected: true, cancelled: true, paused: false, haltedReason: 'user_cancel', lastStopReason: 'user_cancel', updatedAtMs: 3000 },
        oldConv: { activationId: 11111, rounds: 7, injected: true, cancelled: false, updatedAtMs: 2000 },
      },
    }), 'utf8');

    const stats = store.getPersistentStats();
    assert.equal(stats.activeSessions, 1);
    assert.equal(stats.totalRounds, 3);
    assert.equal(stats.haltedSessions, 1);
    assert.equal(stats.cancelledSessions, 1);
    assert.equal(stats.pausedSessions, 0);
    assert.equal(stats.lastStopReason, 'continuing');
    assert.equal(stats.sessions[0].id, longId);
    assert.equal(stats.sessions[0].initialGoal, 'Upgrade Codex barrier physics and self-critique');
    assert.equal(stats.sessions[0].latestUserNote, 'Verify live on macOS');
    assert.ok(stats.sessions[0].displayId.includes('…'));

    assert.equal((await store.mutatePersistentSession({ action: 'bogus', conversationId: longId })).statusCode, 400);
    assert.equal((await store.mutatePersistentSession({ action: 'pause', conversationId: 'missing' })).statusCode, 404);

    const paused = await store.mutatePersistentSession({ action: 'pause', conversationId: longId });
    assert.equal(paused.ok, true);
    assert.equal(paused.persistentStats.pausedSessions, 1);
    assert.equal(paused.persistentStats.activeSessions, 0);

    const resumed = await store.mutatePersistentSession({ action: 'resume', conversationId: 'haltedConv' });
    assert.equal(resumed.ok, true);
    assert.equal(resumed.persistentStats.haltedSessions, 0);
    assert.equal(resumed.persistentStats.activeSessions, 1);

    const reset = await store.mutatePersistentSession({ action: 'reset', conversationId: longId });
    assert.equal(reset.ok, true);
    assert.equal(reset.persistentStats.sessions.find(s => s.id === longId).rounds, 0);
    assert.equal(reset.persistentStats.sessions.find(s => s.id === longId).injected, true);

    const cleared = await store.mutatePersistentSession({ action: 'clear-inactive' });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.affected, 2); // cancelledConv + oldConv
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CDP bridge pins WS port, retries IPv6, skips empty port, backs off non-editor pages, reconnects wedged sessions, handles non-EventTarget WS, and removes binding on stop', async () => {
  // Security: WS port mismatch & missing /devtools/ path rejected
  assert.equal(isAntigravityMainPageTarget({
    type: 'page',
    url: 'http://127.0.0.1:41234/',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9999/devtools/page/1',
  }, { expectedPort: 9222 }), false);
  assert.equal(isAntigravityMainPageTarget({
    type: 'page',
    url: 'http://127.0.0.1:41234/',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/other/endpoint',
  }, { expectedPort: 9222 }), false);

  // IPv6 fallback on ECONNREFUSED
  const seenHosts = [];
  const ipv6Http = {
    get(url, cb) {
      seenHosts.push(url);
      if (url.includes('127.0.0.1')) {
        const handlers = {};
        queueMicrotask(() => {
          const err = new Error('refused');
          err.code = 'ECONNREFUSED';
          handlers.error?.(err);
        });
        return { setTimeout() {}, destroy() {}, on(ev, fn) { handlers[ev] = fn; } };
      }
      const res = {
        statusCode: 200,
        setEncoding() {},
        on(ev, fn) {
          if (ev === 'data') fn(JSON.stringify([{
            id: 'v6-1',
            type: 'page',
            url: 'http://[::1]:50000/',
            webSocketDebuggerUrl: 'ws://[::1]:9222/devtools/page/v6-1',
          }]));
          if (ev === 'end') fn();
        },
      };
      queueMicrotask(() => cb(res));
      return { setTimeout() {}, destroy() {}, on() {} };
    },
  };
  const v6Targets = await listMainWindowTargets(9222, { httpModule: ipv6Http });
  assert.equal(v6Targets.length, 1);
  assert.ok(seenHosts[0].includes('127.0.0.1') && seenHosts[1].includes('[::1]'));

  // Bridge behavior: skip empty port 9111 -> attach 9222; non-EventTarget WS; backoff; reconnect on timeout; setModelEffort; removeBinding
  const tmpDir = mkdtempSync(join(tmpdir(), 'ptmod-cdp-hard-'));
  const portEmpty = join(tmpDir, 'PortEmpty');
  const portLive = join(tmpDir, 'PortLive');
  writeFileSync(portEmpty, '9111\n', 'utf8');
  writeFileSync(portLive, '9222\n', 'utf8');
  const older = new Date(Date.now() - 5000);
  utimesSync(portLive, older, older); // Make empty port newer so fallback MUST scan past []

  const wsLog = [];
  let wsOpens = 0;
  let forceProbeFail = false;
  let latestWs = null;
  class NonEventTargetWs {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      wsOpens += 1;
      latestWs = this;
      queueMicrotask(() => {
        if (url.includes('close-early')) {
          this.readyState = 3;
          this.onclose?.();
          return;
        }
        this.readyState = 1;
        this.onopen?.();
      });
    }
    send(raw) {
      const msg = JSON.parse(raw);
      wsLog.push(msg);
      if (forceProbeFail && msg.method === 'Runtime.evaluate') {
        queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ id: msg.id, error: { message: 'tab hung' } }) }));
        return;
      }
      let result = {};
      if (msg.method === 'Runtime.evaluate') {
        const expr = msg.params?.expression || '';
        if (expr.includes('conversation-list-sidebar')) {
          result = { result: { value: !this.url.includes('non-editor') } };
        } else if (expr.includes('ensureAlive')) {
          result = { result: { value: { alive: true, version: computeBundleVersion('/* v1 */') } } };
        }
      }
      queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ id: msg.id, result }) }));
    }
    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.onclose?.();
    }
  }

  const dualHttp = {
    get(url, cb) {
      const res = {
        statusCode: 200,
        setEncoding() {},
        on(ev, fn) {
          if (ev === 'data') {
            if (url.includes(':9111/')) fn('[]');
            else fn(JSON.stringify([
              { id: 'non-ed', type: 'page', url: 'http://127.0.0.1:4000/docs', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/non-editor' },
              { id: 'main', type: 'page', url: 'http://127.0.0.1:4000/', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/main' },
            ]));
          }
          if (ev === 'end') fn();
        },
      };
      queueMicrotask(() => cb(res));
      return { setTimeout() {}, destroy() {}, on() {} };
    },
  };

  try {
    const store = createConfigStore({ home: tmpDir });
    const winRoaming = join(tmpDir, 'Roaming', 'Antigravity');
    const winLocal = join(tmpDir, 'Local', 'Antigravity');
    mkdirSync(winRoaming, { recursive: true });
    mkdirSync(winLocal, { recursive: true });
    writeFileSync(join(winLocal, 'DevToolsActivePort'), '9111\n', 'utf8');
    writeFileSync(join(winRoaming, 'DevToolsActivePort'), '9222\n', 'utf8');
    utimesSync(join(winRoaming, 'DevToolsActivePort'), older, older);

    const bridge2 = createCdpBridge({
      store,
      platform: 'win32',
      env: { APPDATA: join(tmpDir, 'Roaming'), LOCALAPPDATA: join(tmpDir, 'Local') },
      httpModule: dualHttp,
      WebSocketImpl: NonEventTargetWs,
      readPayload: () => '/* v1 */',
      enableWatch: false,
      nonEditorBackoffMs: 60_000,
    });
    // Calling start() twice must be idempotent
    bridge2.start();
    bridge2.start();

    const s1 = await bridge2.syncAllWindows();
    assert.equal(s1.cdpPort, 9222, 'Must continue past HTTP-200 empty port 9111 to find live port 9222');
    assert.equal(s1.connected, 1);
    const opensAfterFirst = wsOpens;

    // Second sync must NOT re-open non-editor target (backoff active)
    await bridge2.syncAllWindows();
    assert.equal(wsOpens, opensAfterFirst, 'Non-editor target must be backed off');

    // Valid setModelEffort binding updates store; array payload is ignored
    latestWs.onmessage({
      data: JSON.stringify({
        method: 'Runtime.bindingCalled',
        params: { name: '__ptmodCodexSliderBridge', payload: JSON.stringify({ action: 'setModelEffort', payload: ['bad'] }) },
      }),
    });
    latestWs.onmessage({
      data: JSON.stringify({
        method: 'Runtime.bindingCalled',
        params: { name: '__ptmodCodexSliderBridge', payload: JSON.stringify({ action: 'setModelEffort', payload: { base: 'Gemini Neon', effortId: 'xhigh' } }) },
      }),
    });
    assert.equal(store.get().modelEfforts['Gemini Neon'], 'xhigh');

    // Simulated wedged eval error closes session and reconnects on next sync
    forceProbeFail = true;
    const failed = await bridge2.syncAllWindows();
    assert.equal(failed.connected, 0, 'Wedged session must be closed after eval failure');
    forceProbeFail = false;
    const reconnected = await bridge2.syncAllWindows();
    assert.equal(reconnected.connected, 1, 'Bridge must re-attach cleanly after closing wedged session');

    // stop() sends Runtime.removeBinding before dispose
    await bridge2.stop({ disposeWindows: true });
    assert.ok(wsLog.some(m => m.method === 'Runtime.removeBinding' && m.params?.name === '__ptmodCodexSliderBridge'));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Aux Pane API exposes diagnostics, validates /api/settings, serves /api/persistent/session, closes keep-alive sockets promptly, and main.mjs cleans up runtime.json on SIGTERM', async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), 'ptmod-api-test-'));
  const store = createConfigStore({ home: tmpDir });
  const web = await startWebUi({ port: 0, token: '', store });
  try {
    const authHeaders = { 'x-sidecar-token': web.token, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };

    const health = await (await fetch(`http://127.0.0.1:${web.port}/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(Object.hasOwn(health, 'token'), false);

    const status = await (await fetch(`http://127.0.0.1:${web.port}/api/status`, { headers: authHeaders })).json();
    assert.equal(status.diagnostics.nodeVersion, process.version);
    assert.equal(typeof status.diagnostics.hasWebSocket, 'boolean');
    assert.equal(Array.isArray(status.persistentStats.sessions), true);

    // CSP check on GET /: img-src 'self' with no data:
    const rootRes = await fetch(`http://127.0.0.1:${web.port}/`);
    assert.equal(rootRes.status, 200);
    const csp = rootRes.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("img-src 'self'"), `Expected img-src 'self' in CSP: ${csp}`);
    assert.equal(/img-src[^;]*data:/i.test(csp), false, `CSP img-src must not allow data: ${csp}`);

    // GET /logo.svg & /favicon.ico headers and Host guard
    const rawReq = (path, hostHeader) => new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: web.port, path, headers: hostHeader ? { Host: hostHeader } : {} }, res => {
        res.resume();
        resolve({ status: res.statusCode, headers: res.headers });
      });
      req.on('error', reject);
      req.end();
    });
    const logoRes = await fetch(`http://127.0.0.1:${web.port}/logo.svg`);
    assert.equal(logoRes.status, 200);
    assert.equal(logoRes.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
    assert.equal(logoRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(logoRes.headers.get('cache-control'), 'no-store');
    assert.equal((await rawReq('/logo.svg', 'evil.attacker.local')).status, 403);

    const favRes = await fetch(`http://127.0.0.1:${web.port}/favicon.ico`);
    assert.equal(favRes.status, 204);
    assert.equal(favRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await rawReq('/favicon.ico', 'evil.attacker.local')).status, 403);

    // Non-object JSON body rejected with 400
    for (const badBody of ['[]', 'null', '"str"']) {
      const r = await fetch(`http://127.0.0.1:${web.port}/api/settings`, { method: 'POST', headers: authHeaders, body: badBody });
      assert.equal(r.status, 400);
    }

    // Valid strategy setting persisted
    const okSet = await fetch(`http://127.0.0.1:${web.port}/api/settings`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ persistentStrategy: 'strict-verify', persistentMode: true, persistentActivatedAt: 42424 }),
    });
    assert.equal(okSet.status, 200);
    assert.equal((await okSet.json()).config.persistentStrategy, 'strict-verify');

    // /api/persistent/session requires auth, validates input, and performs pause/resume/reset/clear-inactive
    const unauthSess = await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'clear-inactive' }),
    });
    assert.equal(unauthSess.status, 401);

    assert.equal((await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ action: 'unknown', conversationId: 'sess-1' }),
    })).status, 400);
    assert.equal((await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ action: 'pause' }),
    })).status, 400);

    writeFileSync(store.persistentSessionsPath, JSON.stringify({
      v: 1,
      sessions: {
        'sess-1': { activationId: 42424, rounds: 2, cancelled: false, paused: false, updatedAtMs: 1000 },
        'sess-old': { activationId: 11111, rounds: 4, cancelled: false, paused: false, updatedAtMs: 500 },
      },
    }), 'utf8');

    assert.equal((await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ action: 'pause', conversationId: 'no-such-id' }),
    })).status, 404);

    const paused = await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ action: 'pause', conversationId: 'sess-1' }),
    });
    assert.equal(paused.status, 200);
    assert.equal((await paused.json()).persistentStats.pausedSessions, 1);

    const resumed = await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ action: 'resume', conversationId: 'sess-1' }),
    });
    assert.equal(resumed.status, 200);
    assert.equal((await resumed.json()).persistentStats.activeSessions, 1);

    const reset = await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ action: 'reset', conversationId: 'sess-1' }),
    });
    assert.equal(reset.status, 200);
    assert.equal((await reset.json()).persistentStats.sessions.find(s => s.id === 'sess-1').rounds, 0);

    const cleared = await fetch(`http://127.0.0.1:${web.port}/api/persistent/session`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ action: 'clear-inactive' }),
    });
    assert.equal(cleared.status, 200);
    assert.equal((await cleared.json()).affected, 1);

    // Fresh GET /api/status diagnostics immediately reflect on-disk corruption
    writeFileSync(store.configPath, '{bad-settings', 'utf8');
    const futureCfg = new Date(Date.now() + 4000);
    utimesSync(store.configPath, futureCfg, futureCfg);
    writeFileSync(store.persistentSessionsPath, '{bad-sessions', 'utf8');
    const freshStatus = await (await fetch(`http://127.0.0.1:${web.port}/api/status`, { headers: authHeaders })).json();
    assert.equal(freshStatus.diagnostics.settingsHealth, 'invalid_json');
    assert.equal(freshStatus.diagnostics.sessionsHealth, 'invalid_json');
    assert.ok(freshStatus.diagnostics.lastError);

    // 413 sets Connection: close
    const bigRes = await fetch(`http://127.0.0.1:${web.port}/api/settings`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ pad: 'x'.repeat(20_000) }),
    });
    assert.equal(bigRes.status, 413);
    assert.equal((bigRes.headers.get('connection') || '').toLowerCase(), 'close');

    // Keep-alive socket does not block web.close()
    const agent = new http.Agent({ keepAlive: true });
    await new Promise((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port: web.port, path: '/health', agent }, res => {
        res.resume();
        res.on('end', resolve);
      });
      req.on('error', reject);
    });
    const t0 = Date.now();
    await web.close();
    agent.destroy();
    assert.ok(Date.now() - t0 < 2000, 'web.close() must close idle keep-alive sockets promptly');
  } finally {
    await web.close().catch(() => {});
    rmSync(tmpDir, { recursive: true, force: true });
  }

  // Persist failure returns HTTP 500
  const failDir = mkdtempSync(join(tmpdir(), 'ptmod-api-500-'));
  const failStore = createConfigStore({ home: failDir });
  mkdirSync(failStore.configPath, { recursive: true });
  const failWeb = await startWebUi({ port: 0, token: 'test-token-500', store: failStore });
  try {
    const r = await fetch(`http://127.0.0.1:${failWeb.port}/api/settings`, {
      method: 'POST',
      headers: { 'x-sidecar-token': 'test-token-500', 'content-type': 'application/json' },
      body: JSON.stringify({ motion: 'fast' }),
    });
    assert.equal(r.status, 500);
  } finally {
    await failWeb.close();
    rmSync(failDir, { recursive: true, force: true });
  }

  // main.mjs writes runtime.json with pid/startedAt and removes it on graceful shutdown
  // (SIGTERM on POSIX; IPC disconnect on Windows since child.kill('SIGTERM') uses TerminateProcess)
  const mainData = mkdtempSync(join(tmpdir(), 'ptmod-main-int-'));
  try {
    const { spawn } = await import('node:child_process');
    const { existsSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const isWin = process.platform === 'win32';
    const mainScript = join(fileURLToPath(new URL('..', import.meta.url)), 'sidecars', 'codex-slider', 'main.mjs');
    const child = spawn(process.execPath, [mainScript], {
      env: { ...process.env, AGY_PLUGIN_DATA_DIR: mainData, ANTIGRAVITY_SIDECAR_WEB_PORT: '0', ANTIGRAVITY_CDP_PORT_FILE: join(mainData, 'no-port') },
      stdio: isWin ? ['ignore', 'pipe', 'pipe', 'ipc'] : ['ignore', 'pipe', 'pipe'],
    });
    const rtPath = join(mainData, 'runtime.json');
    const deadline = Date.now() + 5000;
    while (!existsSync(rtPath) && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 30));
    }
    assert.equal(existsSync(rtPath), true, 'main.mjs must write runtime.json');
    const rt = JSON.parse(readFileSync(rtPath, 'utf8'));
    assert.equal(rt.pid, child.pid);
    assert.ok(rt.startedAt);
    assert.ok(rt.port > 0);
    const exitCode = await new Promise(resolve => {
      const killTimer = setTimeout(() => {
        try { child.kill(); } catch {}
      }, 5000);
      killTimer.unref?.();
      child.stdout?.resume();
      child.stderr?.resume();
      child.once('exit', code => {
        clearTimeout(killTimer);
        resolve(code);
      });
      if (isWin && child.connected) child.disconnect();
      else child.kill('SIGTERM');
    });
    assert.equal(exitCode, 0);
    assert.equal(existsSync(rtPath), false, 'main.mjs must remove runtime.json on graceful shutdown');
  } finally {
    rmSync(mainData, { recursive: true, force: true });
  }
});
