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
