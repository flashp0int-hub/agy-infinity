import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PLUGIN_ID, PLUGIN_VERSION } from './store.mjs';

const MAX_BODY_BYTES = 16 * 1024;

function findPreloadJs(env = process.env) {
  const candidates = [
    env.ANTIGRAVITY_APP_DATA_DIR && join(env.ANTIGRAVITY_APP_DATA_DIR, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
    join(homedir(), '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      if (existsSync(p)) return readFileSync(p, 'utf8');
    } catch {}
  }
  return '';
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let rejected = false;
    req.on('data', chunk => {
      if (rejected) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        rejected = true;
        const err = new Error('Request body too large');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (rejected) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', err => { if (!rejected) reject(err); });
  });
}

function baseSecurityHeaders(extra = {}) {
  return {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...extra,
  };
}

function sendJson(res, code, data) {
  if (res.writableEnded) return;
  res.writeHead(code, baseSecurityHeaders({ 'content-type': 'application/json; charset=utf-8' }));
  res.end(JSON.stringify(data));
}

export function isLocalRequestAllowed(req, expectedPort = 0, { isApi = false } = {}) {
  const host = String(req?.headers?.host || '').trim().toLowerCase();
  const hostMatch = /^(127\.0\.0\.1|localhost|\[::1\])(?::(\d+))?$/.exec(host);
  if (!hostMatch) return false;
  if (expectedPort > 0 && Number(hostMatch[2] || 80) !== expectedPort) return false;

  const secFetchSite = String(req?.headers?.['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') return false;
  if (isApi && secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') return false;

  const origin = String(req?.headers?.origin || '').trim().toLowerCase();
  if (origin) {
    if (/^vscode-webview:\/\/[a-z0-9._-]+$/.test(origin)) return true;
    const originMatch = /^(https?):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::(\d+))?$/.exec(origin);
    if (!originMatch) return false;
    const oPort = Number(originMatch[3] || (originMatch[1] === 'https' ? 443 : 80));
    const hPort = expectedPort > 0 ? expectedPort : Number(hostMatch[2] || 80);
    if (oPort !== hPort) return false;
  }
  return true;
}

export function renderAuxPaneHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Codex Effort Slider</title>
  <script src="/preload.js"></script>
  <style>
    :root {
      color-scheme: light dark;
      --ui-bg: var(--background, #f6f7f9);
      --ui-card: var(--card, #ffffff);
      --ui-border: var(--border, rgba(15, 23, 42, 0.10));
      --ui-fg: var(--foreground, #111827);
      --ui-muted: var(--muted-foreground, #6b7280);
      --ui-seg: var(--secondary, rgba(15, 23, 42, 0.06));
      --ui-seg-active: var(--background, #ffffff);
      --ui-switch-off: rgba(128, 128, 128, 0.34);
      --ui-switch-off: color-mix(in srgb, var(--ui-fg) 22%, transparent);
      --ui-blue: #2563eb;
      --ui-violet: #6d3fd8;
      --ui-ok: #059669;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --ui-bg: var(--background, #111215);
        --ui-card: var(--card, #1b1c20);
        --ui-border: var(--border, rgba(255, 255, 255, 0.10));
        --ui-fg: var(--foreground, #f4f4f5);
        --ui-muted: var(--muted-foreground, #a1a1aa);
        --ui-seg: var(--secondary, rgba(255, 255, 255, 0.08));
        --ui-seg-active: var(--background, rgba(255, 255, 255, 0.16));
        --ui-blue: #3b82f6;
        --ui-violet: #a78bfa;
        --ui-ok: #34d399;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 0; background: var(--ui-bg); color: var(--ui-fg);
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px; line-height: 1.45; overflow-x: hidden;
    }
    .shell { padding: 14px; overflow-x: hidden; min-height: 100vh; }
    .header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 10px; margin-bottom: 12px; }
    .title { margin: 0; font-size: 15px; font-weight: 600; color: var(--ui-fg); }
    .sub { font-size: 11.5px; color: var(--ui-muted); margin-top: 2px; }
    .pill {
      display: inline-flex; align-items: center; gap: 6px; max-width: 100%;
      padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 500;
      background: var(--ui-card); border: 1px solid var(--ui-border); color: var(--ui-muted);
    }
    .pill[data-ok="1"] { color: var(--ui-ok); border-color: rgba(5, 150, 105, 0.35); border-color: color-mix(in srgb, var(--ui-ok) 35%, transparent); }
    .pill-persistent {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600;
      background: rgba(109, 63, 216, 0.16); color: var(--ui-violet);
    }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; flex-shrink: 0; }
    .card { background: var(--ui-card); border: 1px solid var(--ui-border); border-radius: 14px; padding: 12px; margin-bottom: 10px; }
    .card-persistent[data-active="1"] { border-color: rgba(109, 63, 216, 0.48); box-shadow: 0 0 0 1px rgba(109, 63, 216, 0.16); }
    .section-title { font-size: 12px; font-weight: 600; color: var(--ui-muted); margin: 0 0 8px 0; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 8px; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 5px 0; }
    .row > span { min-width: 0; }
    .row + .row { border-top: 1px solid var(--ui-border); }
    .hint { font-size: 11.5px; color: var(--ui-muted); margin: 4px 0 8px; }
    .launch-tip {
      margin-top: 8px; padding: 7px 9px; border-radius: 9px;
      background: var(--ui-seg); border: 1px solid var(--ui-border);
      font-size: 11px; line-height: 1.45; color: var(--ui-muted); word-break: break-word;
    }
    .launch-tip[hidden] { display: none; }
    .seg { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; padding: 3px; border-radius: 10px; background: var(--ui-seg); margin-bottom: 8px; }
    .seg.seg-4 { grid-auto-flow: row; grid-template-columns: repeat(4, minmax(0, 1fr)); }
    @media (max-width: 360px) {
      .seg.seg-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .seg button {
      min-width: 0; border: 1px solid transparent; background: transparent; color: var(--ui-muted);
      padding: 5px 5px; border-radius: 7px; font: inherit; font-size: 11.5px; font-weight: 500;
      cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .seg button[aria-pressed="true"] { background: var(--ui-seg-active); color: var(--ui-fg); border-color: var(--ui-border); box-shadow: 0 1px 3px rgba(0,0,0,.14); }
    .btn-bar { display: flex; gap: 8px; margin-top: 8px; }
    .btn {
      flex: 1; min-width: 0; padding: 6px 8px; border-radius: 9px; border: 1px solid var(--ui-border);
      background: var(--ui-seg); color: var(--ui-fg); font: inherit; font-size: 12px; font-weight: 500;
      cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .btn:hover { filter: brightness(1.06); }
    .switch {
      appearance: none; -webkit-appearance: none; width: 34px; height: 19px; border-radius: 999px;
      background: var(--ui-switch-off); border: 1px solid var(--ui-border); position: relative; cursor: pointer; flex-shrink: 0;
    }
    .switch:checked { background: var(--ui-blue); border-color: transparent; }
    .switch.violet:checked { background: var(--ui-violet); }
    .switch:disabled { opacity: 0.4; cursor: not-allowed; }
    .switch::after {
      content: ""; position: absolute; top: 2px; left: 2px; width: 13px; height: 13px;
      border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.25); transition: transform .15s ease;
    }
    .switch:checked::after { transform: translateX(15px); }
    .trust-list { margin: 0; padding-left: 16px; color: var(--ui-muted); font-size: 11.5px; }
    .trust-list li { margin: 3px 0; }
  </style>
</head>
<body>
  <main class="shell">
  <div class="header">
    <div>
      <h1 class="title" id="uiTitle">Codex Effort Slider</h1>
      <div class="sub" id="uiSub">v${PLUGIN_VERSION} · Companion Mod</div>
    </div>
    <span class="pill" id="statusPill" data-ok="0"><span class="dot"></span><span id="statusText">...</span></span>
  </div>

  <div class="card">
    <div class="row">
      <span id="lblEnabled">启用 Codex 思考条</span>
      <input type="checkbox" class="switch" id="swEnabled" checked>
    </div>
    <div class="btn-bar">
      <button type="button" class="btn" id="btnSync">重新同步窗口</button>
      <button type="button" class="btn" id="btnReset">恢复默认</button>
    </div>
    <div class="launch-tip" id="launchTip" hidden></div>
  </div>

  <div class="card card-persistent" id="persistentCard" data-active="0">
    <div class="section-title">
      <span id="lblPersistentTitle">持续模式 (∞ Persistent)</span>
      <span class="pill-persistent" id="persistentBadge">∞</span>
    </div>
    <div class="hint" id="lblPersistentHint"></div>
    <div class="row">
      <span id="lblPersistentActive">当前激活 ∞ 持续自审循环</span>
      <input type="checkbox" class="switch violet" id="swPersistent">
    </div>
    <div class="row">
      <span id="lblPersistentEntry">在滑块旁显示 ∞ 持续入口</span>
      <input type="checkbox" class="switch" id="swEnablePersistent" checked>
    </div>
    <div id="persistentRoundsRow" style="margin-top:8px"></div>
  </div>

  <div class="card" id="prefsCard"></div>

  <div class="card">
    <div class="section-title" id="lblTrust">安全与防封号边界</div>
    <ul class="trust-list" id="trustList"></ul>
  </div>
  </main>

  <script src="/app.js"></script>
</body>
</html>`;
}

function renderAuxPaneAppJs() {
  return `(() => {
    const injectedCfg = (typeof window.__ANTIGRAVITY_SIDECAR_CONFIG__ === 'object' && window.__ANTIGRAVITY_SIDECAR_CONFIG__ !== null)
      ? window.__ANTIGRAVITY_SIDECAR_CONFIG__
      : null;
    const cfgToken = (injectedCfg && typeof injectedCfg.token === 'string') ? injectedCfg.token.trim() : '';
    const rawSearch = (typeof window.__ANTIGRAVITY_SIDECAR_SEARCH__ === 'string' && window.__ANTIGRAVITY_SIDECAR_SEARCH__)
      ? window.__ANTIGRAVITY_SIDECAR_SEARCH__
      : (location.search || '');
    const searchStr = rawSearch && !rawSearch.startsWith('?') ? ('?' + rawSearch) : rawSearch;
    const qs = new URLSearchParams(searchStr);
    const token = cfgToken || (qs.get('token') || '').trim();
    const locQs = new URLSearchParams(location.search || '');
    if (locQs.has('token') && history.replaceState) {
      try {
        locQs.delete('token');
        const clean = location.pathname + (locQs.toString() ? '?' + locQs.toString() : '') + location.hash;
        history.replaceState(null, '', clean);
      } catch {}
    }
    const headers = () => ({ 'x-sidecar-token': token, 'content-type': 'application/json' });

    const COPY = {
      'zh-CN': {
        enabled: '启用 Codex 思考条',
        sync: '重新同步窗口',
        reset: '恢复默认',
        connected: n => '已挂载 ' + n + ' 个窗口',
        waiting: '等待 Antigravity 调试端口',
        launchTipDarwin: '未检测到本地调试端口：建议安装 agy-powertools，或在终端运行 open -a "Antigravity" --args --remote-debugging-port=0 启动。',
        launchTipOther: '未检测到本地调试端口：建议安装 agy-powertools，或使用 --remote-debugging-port=0 参数启动 Antigravity。',
        persistentTitle: '持续模式 (∞ Persistent)',
        persistentHint: '以当前模型最高原生思考档位，通过 Antigravity 官方 hooks.json Stop 钩子强制持续自我审视与递归优化交付，直至 5h 额度耗尽或手动停止。',
        persistentActive: '当前激活 ∞ 持续自审循环',
        persistentEntry: '在滑块旁显示 ∞ 持续入口',
        persistentOn: r => r > 0 ? ('∞ 运行中 · 已自审 ' + r + ' 轮') : '∞ 已就绪',
        persistentOff: '未激活',
        persistentCapTitle: '持续迭代轮次上限',
        persistentCapOpts: [[0, '不限'], [5, '5 轮'], [15, '15 轮'], [30, '30 轮']],
        entryMode: '默认视图',
        entryOpts: [['slider-first', '先调思考条'], ['model-first', '先选模型']],
        motion: '滑块物理手感',
        motionOpts: [['full', '平滑阻尼'], ['fast', '快速吸附'], ['quick', '极简直跳']],
        ticks: '刻度圆点',
        ticksOpts: [['codex', '原版'], ['dim', '柔和'], ['hidden', '隐藏已过']],
        lang: '界面语言',
        langOpts: [['auto', '跟随宿主'], ['zh-CN', '简体中文'], ['en', 'English']],
        toggles: [
          ['showSparkles', '最高档极光与星尘粒子'],
          ['showQuotaWarning', '最高档「更快消耗使用额度」提示'],
          ['showSelectEffortLabel', '展开时按钮显示「选择强度」'],
          ['rememberPerModelEffort', '按模型记住上次选择的思考强度'],
        ],
        trustTitle: '安全与防封号边界',
        trustItems: [
          '不修改客户端安装文件或 app.asar，仅通过本机 127.0.0.1 CDP 渲染界面',
          '持续模式 100% 依赖 Antigravity 官方插件 hooks.json（PreInvocation + Stop），尊重用户停止、子智能体与额度耗尽信号',
          '零外网请求、零 API 代理拦截、零账号凭据/Token 读取',
          '纯 DOM API 渲染，停用或卸载即彻底还原原生界面；Shift+点击随时打开原生菜单'
        ]
      },
      en: {
        enabled: 'Enable Codex Effort Slider',
        sync: 'Re-sync Windows',
        reset: 'Reset Defaults',
        connected: n => 'Attached to ' + n + ' window(s)',
        waiting: 'Waiting for DevTools port',
        launchTipDarwin: 'No local DevTools port detected: install agy-powertools, or launch via open -a "Antigravity" --args --remote-debugging-port=0.',
        launchTipOther: 'No local DevTools port detected: install agy-powertools, or launch Antigravity with --remote-debugging-port=0.',
        persistentTitle: 'Persistent Mode (∞)',
        persistentHint: 'Locks the active model to its highest native effort and uses Antigravity official plugin hooks.json (PreInvocation + Stop) to recursively self-audit and refine deliverables until 5h quota exhaustion or manual stop.',
        persistentActive: 'Persistent recursive loop armed',
        persistentEntry: 'Show ∞ button beside effort rail',
        persistentOn: r => r > 0 ? ('∞ Active · ' + r + ' audit round(s)') : '∞ Armed',
        persistentOff: 'Standby',
        persistentCapTitle: 'Recursive audit round limit',
        persistentCapOpts: [[0, 'Unlimited'], [5, '5'], [15, '15'], [30, '30']],
        entryMode: 'Default View',
        entryOpts: [['slider-first', 'Slider first'], ['model-first', 'Model first']],
        motion: 'Slider Motion',
        motionOpts: [['full', 'Smooth'], ['fast', 'Fast'], ['quick', 'Instant']],
        ticks: 'Detent Dots',
        ticksOpts: [['codex', 'Codex'], ['dim', 'Uniform'], ['hidden', 'Hide passed']],
        lang: 'Language',
        langOpts: [['auto', 'Auto'], ['zh-CN', '简体中文'], ['en', 'English']],
        toggles: [
          ['showSparkles', 'Top-tier aurora & starfield'],
          ['showQuotaWarning', 'Top-tier quota speed notice'],
          ['showSelectEffortLabel', '"Select effort" pill while open'],
          ['rememberPerModelEffort', 'Remember effort per model'],
        ],
        trustTitle: 'Security & Non-Intrusive Boundaries',
        trustItems: [
          'Zero client binary edits; attaches via local 127.0.0.1 loopback CDP only',
          'Persistent Mode runs strictly via official Antigravity hooks.json (PreInvocation + Stop), honoring user cancel, subagents, and quota exhaustion',
          'Zero outbound network calls, zero API interception, zero OAuth/token access',
          'Pure safe DOM API with clean native teardown on disable; Shift+Click opens native menu'
        ]
      }
    };

    let state = null;
    function el(tag, attrs, text) {
      const n = document.createElement(tag);
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
          if (k === 'className') n.className = v;
          else n.setAttribute(k, String(v));
        }
      }
      if (text !== undefined) n.textContent = text;
      return n;
    }

    async function savePatch(patch) {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        if (state) { state.config = data.config; render(); }
      }
    }

    function render() {
      if (!state) return;
      const cfg = state.config || {};
      const stats = state.persistentStats || { totalRounds: 0 };
      const lang = cfg.effectiveLanguage === 'en' ? 'en' : 'zh-CN';
      const c = COPY[lang] || COPY['zh-CN'];

      document.getElementById('lblEnabled').textContent = c.enabled;
      document.getElementById('swEnabled').checked = cfg.enabled !== false;
      document.getElementById('btnSync').textContent = c.sync;
      document.getElementById('btnReset').textContent = c.reset;

      const conn = Number(state.bridge?.connectedCount || 0);
      const pill = document.getElementById('statusPill');
      pill.setAttribute('data-ok', conn > 0 ? '1' : '0');
      document.getElementById('statusText').textContent = conn > 0 ? c.connected(conn) : c.waiting;
      const tipEl = document.getElementById('launchTip');
      if (tipEl) {
        tipEl.hidden = conn > 0;
        tipEl.textContent = state.platform === 'darwin' ? c.launchTipDarwin : c.launchTipOther;
      }

      const pActive = Boolean(cfg.enablePersistentMode && cfg.persistentMode);
      const pCard = document.getElementById('persistentCard');
      pCard.setAttribute('data-active', pActive ? '1' : '0');
      document.getElementById('lblPersistentTitle').textContent = c.persistentTitle;
      document.getElementById('lblPersistentHint').textContent = c.persistentHint;
      document.getElementById('lblPersistentActive').textContent = c.persistentActive;
      document.getElementById('lblPersistentEntry').textContent = c.persistentEntry;
      document.getElementById('persistentBadge').textContent = pActive ? c.persistentOn(Number(stats.totalRounds || 0)) : c.persistentOff;
      const swP = document.getElementById('swPersistent');
      swP.checked = pActive;
      swP.disabled = !cfg.enablePersistentMode;
      document.getElementById('swEnablePersistent').checked = cfg.enablePersistentMode !== false;

      const pRounds = document.getElementById('persistentRoundsRow');
      pRounds.replaceChildren();
      pRounds.appendChild(el('div', { className: 'section-title' }, c.persistentCapTitle));
      const capSeg = el('div', { className: 'seg seg-4' });
      for (const [val, label] of c.persistentCapOpts) {
        const btn = el('button', { type: 'button', 'aria-pressed': Number(cfg.persistentMaxRounds || 0) === val ? 'true' : 'false' }, label);
        btn.addEventListener('click', () => savePatch({ persistentMaxRounds: val }));
        capSeg.appendChild(btn);
      }
      pRounds.appendChild(capSeg);

      const card = document.getElementById('prefsCard');
      card.replaceChildren();
      function addSeg(title, key, opts) {
        card.appendChild(el('div', { className: 'section-title' }, title));
        const seg = el('div', { className: 'seg' });
        for (const [val, label] of opts) {
          const btn = el('button', { type: 'button', 'aria-pressed': cfg[key] === val ? 'true' : 'false' }, label);
          btn.addEventListener('click', () => savePatch({ [key]: val }));
          seg.appendChild(btn);
        }
        card.appendChild(seg);
      }

      addSeg(c.entryMode, 'entryMode', c.entryOpts);
      addSeg(c.motion, 'motion', c.motionOpts);
      addSeg(c.ticks, 'reachedTicks', c.ticksOpts);
      addSeg(c.lang, 'language', c.langOpts);

      for (const [key, label] of c.toggles) {
        const row = el('div', { className: 'row' });
        row.appendChild(el('span', null, label));
        const sw = el('input', { type: 'checkbox', className: 'switch' });
        sw.checked = Boolean(cfg[key]);
        sw.addEventListener('change', () => savePatch({ [key]: Boolean(sw.checked) }));
        row.appendChild(sw);
        card.appendChild(row);
      }

      document.getElementById('lblTrust').textContent = c.trustTitle;
      const list = document.getElementById('trustList');
      list.replaceChildren();
      for (const item of c.trustItems) list.appendChild(el('li', null, item));
    }

    async function poll() {
      try {
        const res = await fetch('/api/status', { headers: headers() });
        if (res.ok) { state = await res.json(); render(); }
      } catch {}
    }

    document.getElementById('swEnabled').addEventListener('change', ev => savePatch({ enabled: Boolean(ev.target.checked) }));
    document.getElementById('swPersistent').addEventListener('change', ev => savePatch({ persistentMode: Boolean(ev.target.checked) }));
    document.getElementById('swEnablePersistent').addEventListener('change', ev => savePatch({ enablePersistentMode: Boolean(ev.target.checked) }));
    document.getElementById('btnSync').addEventListener('click', async () => {
      await fetch('/api/sync', { method: 'POST', headers: headers(), body: '{}' });
      await poll();
    });
    document.getElementById('btnReset').addEventListener('click', () => savePatch({ reset: true }));

    poll();
    setInterval(poll, 4000);
  })();`;
}

export function startWebUi({
  port = Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0),
  token = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '',
  store,
  bridge,
  env = process.env,
} = {}) {
  // Fail-closed: always enforce a non-empty secret token (host-supplied or random per-boot)
  // NEVER embed effectiveToken in any unauthenticated response (/app.js, /, etc.)
  const effectiveToken = (typeof token === 'string' && token.trim()) ? token.trim() : randomBytes(32).toString('hex');
  const preloadJs = findPreloadJs(env);
  let boundPort = port;

  function isTokenAuthorized(req) {
    const rawHeader = req.headers['x-sidecar-token'];
    const provided = String(Array.isArray(rawHeader) ? rawHeader[0] : (rawHeader || ''));
    if (!provided) return false;
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(effectiveToken, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  const server = createServer(async (req, res) => {
    try {
      if (!isLocalRequestAllowed(req, boundPort)) {
        return sendJson(res, 403, { error: 'Forbidden host or origin' });
      }

      let url;
      try {
        url = new URL(req.url || '/', `http://127.0.0.1:${boundPort || 80}`);
      } catch {
        return sendJson(res, 400, { error: 'Malformed URL' });
      }
      const path = url.pathname;

      if (req.method === 'GET' && path === '/preload.js') {
        res.writeHead(200, baseSecurityHeaders({ 'content-type': 'application/javascript; charset=utf-8' }));
        res.end(preloadJs);
        return;
      }

      if (req.method === 'GET' && path === '/app.js') {
        res.writeHead(200, baseSecurityHeaders({ 'content-type': 'application/javascript; charset=utf-8' }));
        res.end(renderAuxPaneAppJs());
        return;
      }

      if (req.method === 'GET' && path === '/health') {
        return sendJson(res, 200, {
          id: PLUGIN_ID,
          version: PLUGIN_VERSION,
          ok: true,
          connectedWindows: bridge ? bridge.connectedCount() : 0,
        });
      }

      if (req.method === 'GET' && path === '/') {
        res.writeHead(200, baseSecurityHeaders({
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'",
        }));
        res.end(renderAuxPaneHtml());
        return;
      }

      if (path.startsWith('/api/') && !isLocalRequestAllowed(req, boundPort, { isApi: true })) {
        return sendJson(res, 403, { error: 'Forbidden cross-port API request' });
      }

      // Reject query-string tokens on API endpoints (header x-sidecar-token only)
      if (!isTokenAuthorized(req)) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }

      if (req.method === 'GET' && path === '/api/status') {
        return sendJson(res, 200, {
          id: PLUGIN_ID,
          version: PLUGIN_VERSION,
          platform: process.platform,
          config: store ? store.getClientConfig() : {},
          persistentStats: store ? store.getPersistentStats() : { activeSessions: 0, totalRounds: 0, lastRoundAt: null },
          bridge: bridge ? bridge.getStatus() : {},
        });
      }
      if (req.method === 'POST' && path === '/api/settings') {
        const body = await readJsonBody(req);
        const config = store ? store.update(body) : {};
        bridge?.broadcastConfig();
        return sendJson(res, 200, { ok: true, config });
      }
      if (req.method === 'POST' && path === '/api/sync') {
        const sync = bridge ? await bridge.syncAllWindows({ forceReinject: true }) : { ok: false };
        return sendJson(res, 200, { ok: true, sync, bridge: bridge?.getStatus?.() || {} });
      }
      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const code = err?.statusCode === 413 ? 413 : 400;
      sendJson(res, code, { error: err?.message || 'Bad request' });
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        server,
        port: boundPort,
        token: effectiveToken,
        close: () => new Promise(done => server.close(() => done())),
      });
    });
  });
}
