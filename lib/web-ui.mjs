import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, PLUGIN_VERSION } from './store.mjs';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_LOGO_BYTES = 128 * 1024;
const LOGO_SVG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'logo.svg');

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
        err.closeConnection = true;
        try { req.pause(); } catch {}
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

function sendJson(res, code, data, extraHeaders = {}) {
  if (res.writableEnded) return;
  res.writeHead(code, baseSecurityHeaders({ 'content-type': 'application/json; charset=utf-8', ...extraHeaders }));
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
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Codex Effort Slider</title>
  <link rel="icon" type="image/svg+xml" href="/logo.svg">
  <script src="/preload.js"></script>
  <style>
    :root {
      color-scheme: light dark;
      --ui-bg: var(--background, #f7f7f8);
      --ui-card: var(--card, #ffffff);
      --ui-border: var(--border, rgba(0, 0, 0, 0.08));
      --ui-border-strong: rgba(0, 0, 0, 0.14);
      --ui-fg: var(--foreground, #141416);
      --ui-muted: var(--muted-foreground, #52525b);
      --ui-seg: #ededf0;
      --ui-seg-active: #ffffff;
      --ui-seg-active-border: rgba(0, 0, 0, 0.07);
      --ui-seg-active-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), 0 0 0 0.5px rgba(0, 0, 0, 0.04);
      --ui-btn-bg: #f1f1f4;
      --ui-btn-hover: #e5e5ea;
      --ui-btn-active: #dcdce2;
      --ui-switch-off: rgba(20, 20, 22, 0.18);
      --ui-switch-on: #18181b;
      --ui-switch-thumb: #ffffff;
      --ui-focus: rgba(24, 24, 27, 0.55);
      --ui-violet: #6d3fd8;
      --ui-violet-text: #5b21b6;
      --ui-violet-soft: linear-gradient(135deg, rgba(59, 118, 246, 0.13), rgba(109, 63, 216, 0.16), rgba(177, 124, 255, 0.14));
      --ui-violet-border: rgba(109, 63, 216, 0.28);
      --ui-ok: #047857;
      --ui-ok-bg: rgba(4, 120, 87, 0.08);
      --ui-ok-border: rgba(4, 120, 87, 0.24);
      --ui-warn: #92400e;
      --ui-warn-bg: rgba(217, 119, 6, 0.10);
      --ui-warn-border: rgba(217, 119, 6, 0.24);
      --ui-err: #b91c1c;
      --ui-err-bg: rgba(220, 38, 38, 0.08);
      --ui-err-border: rgba(220, 38, 38, 0.26);
      --ui-skeleton: rgba(0, 0, 0, 0.06);
      --ui-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --ui-bg: var(--background, #1d1d20);
        --ui-card: var(--card, #262629);
        --ui-border: var(--border, rgba(255, 255, 255, 0.10));
        --ui-border-strong: rgba(255, 255, 255, 0.16);
        --ui-fg: var(--foreground, #f4f4f5);
        --ui-muted: var(--muted-foreground, #a1a1aa);
        --ui-seg: rgba(0, 0, 0, 0.24);
        --ui-seg-active: #3a3a3f;
        --ui-seg-active-border: rgba(255, 255, 255, 0.10);
        --ui-seg-active-shadow: 0 1px 2px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        --ui-btn-bg: rgba(255, 255, 255, 0.07);
        --ui-btn-hover: rgba(255, 255, 255, 0.12);
        --ui-btn-active: rgba(255, 255, 255, 0.16);
        --ui-switch-off: rgba(255, 255, 255, 0.18);
        --ui-switch-on: #f4f4f5;
        --ui-switch-thumb: #18181b;
        --ui-focus: rgba(244, 244, 245, 0.65);
        --ui-violet: #8b5cf6;
        --ui-violet-text: #c4b5fd;
        --ui-violet-soft: linear-gradient(135deg, rgba(59, 118, 246, 0.20), rgba(109, 63, 216, 0.24), rgba(177, 124, 255, 0.20));
        --ui-violet-border: rgba(167, 139, 250, 0.34);
        --ui-ok: #34d399;
        --ui-ok-bg: rgba(52, 211, 153, 0.12);
        --ui-ok-border: rgba(52, 211, 153, 0.28);
        --ui-warn: #fcd34d;
        --ui-warn-bg: rgba(245, 158, 11, 0.13);
        --ui-warn-border: rgba(245, 158, 11, 0.28);
        --ui-err: #fca5a5;
        --ui-err-bg: rgba(239, 68, 68, 0.14);
        --ui-err-border: rgba(239, 68, 68, 0.32);
        --ui-skeleton: rgba(255, 255, 255, 0.08);
      }
    }
    :root[data-theme="dark"], :root.dark, :root.vscode-dark, .monaco-workbench.vs-dark,
    body[data-theme="dark"], body.dark, body.vscode-dark, body.vscode-high-contrast, body[data-agy-theme="dark"] {
      color-scheme: dark;
      --ui-bg: var(--background, #1d1d20);
      --ui-card: var(--card, #262629);
      --ui-border: var(--border, rgba(255, 255, 255, 0.10));
      --ui-border-strong: rgba(255, 255, 255, 0.16);
      --ui-fg: var(--foreground, #f4f4f5);
      --ui-muted: var(--muted-foreground, #a1a1aa);
      --ui-seg: rgba(0, 0, 0, 0.24);
      --ui-seg-active: #3a3a3f;
      --ui-seg-active-border: rgba(255, 255, 255, 0.10);
      --ui-seg-active-shadow: 0 1px 2px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      --ui-btn-bg: rgba(255, 255, 255, 0.07);
      --ui-btn-hover: rgba(255, 255, 255, 0.12);
      --ui-btn-active: rgba(255, 255, 255, 0.16);
      --ui-switch-off: rgba(255, 255, 255, 0.18);
      --ui-switch-on: #f4f4f5;
      --ui-switch-thumb: #18181b;
      --ui-focus: rgba(244, 244, 245, 0.65);
      --ui-violet: #8b5cf6;
      --ui-violet-text: #c4b5fd;
      --ui-violet-soft: linear-gradient(135deg, rgba(59, 118, 246, 0.20), rgba(109, 63, 216, 0.24), rgba(177, 124, 255, 0.20));
      --ui-violet-border: rgba(167, 139, 250, 0.34);
      --ui-ok: #34d399;
      --ui-ok-bg: rgba(52, 211, 153, 0.12);
      --ui-ok-border: rgba(52, 211, 153, 0.28);
      --ui-warn: #fcd34d;
      --ui-warn-bg: rgba(245, 158, 11, 0.13);
      --ui-warn-border: rgba(245, 158, 11, 0.28);
      --ui-err: #fca5a5;
      --ui-err-bg: rgba(239, 68, 68, 0.14);
      --ui-err-border: rgba(239, 68, 68, 0.32);
      --ui-skeleton: rgba(255, 255, 255, 0.08);
    }
    :root[data-theme="light"], :root.light, :root.vscode-light,
    body[data-theme="light"], body.light, body.vscode-light, body[data-agy-theme="light"] {
      color-scheme: light;
      --ui-bg: var(--background, #f7f7f8);
      --ui-card: var(--card, #ffffff);
      --ui-border: var(--border, rgba(0, 0, 0, 0.08));
      --ui-border-strong: rgba(0, 0, 0, 0.14);
      --ui-fg: var(--foreground, #141416);
      --ui-muted: var(--muted-foreground, #52525b);
      --ui-seg: #ededf0;
      --ui-seg-active: #ffffff;
      --ui-seg-active-border: rgba(0, 0, 0, 0.07);
      --ui-seg-active-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), 0 0 0 0.5px rgba(0, 0, 0, 0.04);
      --ui-btn-bg: #f1f1f4;
      --ui-btn-hover: #e5e5ea;
      --ui-btn-active: #dcdce2;
      --ui-switch-off: rgba(20, 20, 22, 0.18);
      --ui-switch-on: #18181b;
      --ui-switch-thumb: #ffffff;
      --ui-focus: rgba(24, 24, 27, 0.55);
      --ui-violet: #6d3fd8;
      --ui-violet-text: #5b21b6;
      --ui-violet-soft: linear-gradient(135deg, rgba(59, 118, 246, 0.13), rgba(109, 63, 216, 0.16), rgba(177, 124, 255, 0.14));
      --ui-violet-border: rgba(109, 63, 216, 0.28);
      --ui-ok: #047857;
      --ui-ok-bg: rgba(4, 120, 87, 0.08);
      --ui-ok-border: rgba(4, 120, 87, 0.24);
      --ui-warn: #92400e;
      --ui-warn-bg: rgba(217, 119, 6, 0.10);
      --ui-warn-border: rgba(217, 119, 6, 0.24);
      --ui-err: #b91c1c;
      --ui-err-bg: rgba(220, 38, 38, 0.08);
      --ui-err-border: rgba(220, 38, 38, 0.26);
      --ui-skeleton: rgba(0, 0, 0, 0.06);
    }
    :root[data-detected-theme="dark"] {
      --ui-border-strong: rgba(255, 255, 255, 0.16);
      --ui-seg: rgba(0, 0, 0, 0.24);
      --ui-seg-active: #3a3a3f;
      --ui-seg-active-border: rgba(255, 255, 255, 0.10);
      --ui-seg-active-shadow: 0 1px 2px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      --ui-btn-bg: rgba(255, 255, 255, 0.07);
      --ui-btn-hover: rgba(255, 255, 255, 0.12);
      --ui-btn-active: rgba(255, 255, 255, 0.16);
      --ui-switch-off: rgba(255, 255, 255, 0.18);
      --ui-switch-on: #f4f4f5;
      --ui-switch-thumb: #18181b;
      --ui-focus: rgba(244, 244, 245, 0.65);
      --ui-violet: #8b5cf6;
      --ui-violet-text: #c4b5fd;
      --ui-violet-soft: linear-gradient(135deg, rgba(59, 118, 246, 0.20), rgba(109, 63, 216, 0.24), rgba(177, 124, 255, 0.20));
      --ui-violet-border: rgba(167, 139, 250, 0.34);
      --ui-ok: #34d399;
      --ui-ok-bg: rgba(52, 211, 153, 0.12);
      --ui-ok-border: rgba(52, 211, 153, 0.28);
      --ui-warn: #fcd34d;
      --ui-warn-bg: rgba(245, 158, 11, 0.13);
      --ui-warn-border: rgba(245, 158, 11, 0.28);
      --ui-err: #fca5a5;
      --ui-err-bg: rgba(239, 68, 68, 0.14);
      --ui-err-border: rgba(239, 68, 68, 0.32);
      --ui-skeleton: rgba(255, 255, 255, 0.08);
    }
    :root[data-detected-theme="light"] {
      --ui-border-strong: rgba(0, 0, 0, 0.14);
      --ui-seg: #ededf0;
      --ui-seg-active: #ffffff;
      --ui-seg-active-border: rgba(0, 0, 0, 0.07);
      --ui-seg-active-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), 0 0 0 0.5px rgba(0, 0, 0, 0.04);
      --ui-btn-bg: #f1f1f4;
      --ui-btn-hover: #e5e5ea;
      --ui-btn-active: #dcdce2;
      --ui-switch-off: rgba(20, 20, 22, 0.18);
      --ui-switch-on: #18181b;
      --ui-switch-thumb: #ffffff;
      --ui-focus: rgba(24, 24, 27, 0.55);
      --ui-violet: #6d3fd8;
      --ui-violet-text: #5b21b6;
      --ui-violet-soft: linear-gradient(135deg, rgba(59, 118, 246, 0.13), rgba(109, 63, 216, 0.16), rgba(177, 124, 255, 0.14));
      --ui-violet-border: rgba(109, 63, 216, 0.28);
      --ui-ok: #047857;
      --ui-ok-bg: rgba(4, 120, 87, 0.08);
      --ui-ok-border: rgba(4, 120, 87, 0.24);
      --ui-warn: #92400e;
      --ui-warn-bg: rgba(217, 119, 6, 0.10);
      --ui-warn-border: rgba(217, 119, 6, 0.24);
      --ui-err: #b91c1c;
      --ui-err-bg: rgba(220, 38, 38, 0.08);
      --ui-err-border: rgba(220, 38, 38, 0.26);
      --ui-skeleton: rgba(0, 0, 0, 0.06);
    }

    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    body {
      margin: 0;
      padding: 0;
      background: var(--ui-bg);
      color: var(--ui-fg);
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
      overflow-x: hidden;
    }
    .shell {
      padding: 12px;
      max-width: 560px;
      margin: 0 auto;
      min-height: 100vh;
      overflow-x: hidden;
    }

    /* Focus rings */
    button:focus-visible,
    input.switch:focus-visible,
    summary:focus-visible {
      outline: 2px solid var(--ui-focus);
      outline-offset: 2px;
    }
    .switch.violet:focus-visible {
      outline-color: var(--ui-violet);
    }

    /* Header */
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
      padding: 2px 2px 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .brand-logo {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      flex-shrink: 0;
      display: block;
    }
    .brand-text { min-width: 0; }
    .title {
      margin: 0;
      font-size: 13.5px;
      font-weight: 600;
      letter-spacing: -0.015em;
      color: var(--ui-fg);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sub {
      font-size: 11px;
      color: var(--ui-muted);
      line-height: 1.25;
      margin-top: 1px;
    }

    /* Status & nebula pills */
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 500;
      background: var(--ui-card);
      border: 1px solid var(--ui-border);
      color: var(--ui-muted);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .pill[data-ok="1"] {
      color: var(--ui-ok);
      background: var(--ui-ok-bg);
      border-color: var(--ui-ok-border);
    }
    .pill-persistent {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: var(--ui-seg);
      border: 1px solid var(--ui-border);
      color: var(--ui-muted);
      white-space: nowrap;
    }
    .card-persistent[data-active="1"] .pill-persistent {
      background: var(--ui-violet-soft);
      border-color: var(--ui-violet-border);
      color: var(--ui-violet-text);
    }
    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
    }

    /* Inline feedback banner */
    .banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 10px;
      margin-bottom: 10px;
      border-radius: 10px;
      border: 1px solid var(--ui-border);
      background: var(--ui-card);
      color: var(--ui-fg);
      font-size: 11.5px;
      line-height: 1.4;
    }
    .banner[data-tone="error"] {
      background: var(--ui-err-bg);
      border-color: var(--ui-err-border);
      color: var(--ui-err);
    }
    .banner[data-tone="ok"] {
      background: var(--ui-ok-bg);
      border-color: var(--ui-ok-border);
      color: var(--ui-ok);
    }
    .banner[data-tone="warn"] {
      background: var(--ui-warn-bg);
      border-color: var(--ui-warn-border);
      color: var(--ui-warn);
    }
    .banner-msg {
      min-width: 0;
      word-break: break-word;
    }

    /* Skeleton loading state */
    .skeleton-card {
      background: var(--ui-card);
      border: 1px solid var(--ui-border);
      border-radius: 12px;
      padding: 12px;
      margin-bottom: 10px;
    }
    .skel-line {
      height: 10px;
      border-radius: 5px;
      background: var(--ui-skeleton);
      margin-bottom: 9px;
    }
    .skel-line:last-child { margin-bottom: 0; }
    .skel-w45 { width: 45%; }
    .skel-w70 { width: 70%; }
    .skel-w100 { width: 100%; height: 28px; border-radius: 8px; }

    /* Cards */
    .card {
      background: var(--ui-card);
      border: 1px solid var(--ui-border);
      border-radius: 12px;
      padding: 11px 12px;
      margin-bottom: 10px;
      transition: opacity 0.16s ease;
    }
    .card[data-disabled="1"] {
      opacity: 0.56;
    }
    .card-persistent[data-active="1"] {
      border-color: var(--ui-violet-border);
    }

    .section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px 8px;
      margin-bottom: 6px;
    }
    .section-title {
      font-size: 12px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--ui-fg);
      margin: 0;
    }
    .group-label {
      font-size: 11px;
      font-weight: 500;
      color: var(--ui-muted);
      margin: 10px 0 5px;
    }
    .group-label:first-child { margin-top: 0; }
    .hint {
      font-size: 11.5px;
      color: var(--ui-muted);
      margin: 0 0 8px;
      line-height: 1.45;
    }
    .sub-caption {
      font-size: 11px;
      color: var(--ui-muted);
      margin: 4px 0 0;
      line-height: 1.35;
    }
    .launch-tip {
      margin-top: 8px;
      padding: 7px 9px;
      border-radius: 8px;
      background: var(--ui-seg);
      border: 1px solid var(--ui-border);
      font-size: 11px;
      line-height: 1.45;
      color: var(--ui-muted);
      word-break: break-word;
    }

    /* Rows & switches */
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 6px 0;
    }
    .row + .row {
      border-top: 1px solid var(--ui-border);
    }
    .row-label {
      flex: 1;
      min-width: 0;
      font-size: 12.5px;
      color: var(--ui-fg);
      cursor: pointer;
    }
    .row-label[data-disabled="1"] {
      color: var(--ui-muted);
      cursor: not-allowed;
    }
    .switch {
      appearance: none;
      -webkit-appearance: none;
      width: 32px;
      height: 18px;
      border-radius: 999px;
      background: var(--ui-switch-off);
      border: 1px solid transparent;
      position: relative;
      cursor: pointer;
      flex-shrink: 0;
      margin: 0;
      transition: background-color 0.14s ease, opacity 0.14s ease;
    }
    .switch:checked {
      background: var(--ui-switch-on);
    }
    .switch.violet:checked {
      background: var(--ui-violet);
    }
    .switch::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.24);
      transition: transform 0.15s cubic-bezier(0.2, 0.8, 0.2, 1), background-color 0.14s ease;
    }
    .switch:checked::after {
      transform: translateX(14px);
      background: var(--ui-switch-thumb);
    }
    .switch.violet:checked::after {
      background: #ffffff;
    }
    .switch:disabled,
    .switch[aria-disabled="true"] {
      opacity: 0.42;
      cursor: not-allowed;
    }
    .switch[data-busy="1"] {
      opacity: 0.65;
    }

    /* Segmented controls */
    .seg {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      gap: 2px;
      padding: 3px;
      border-radius: 9px;
      background: var(--ui-seg);
      border: 1px solid var(--ui-border);
    }
    .seg.seg-4 {
      grid-auto-flow: row;
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    @media (max-width: 320px) {
      .seg.seg-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .seg button {
      min-width: 0;
      border: 1px solid transparent;
      background: transparent;
      color: var(--ui-muted);
      padding: 4px 6px;
      border-radius: 6px;
      font: inherit;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background-color 0.13s ease, color 0.13s ease, box-shadow 0.13s ease, border-color 0.13s ease;
    }
    .seg button:hover:not(:disabled):not([aria-disabled="true"]):not([aria-pressed="true"]) {
      color: var(--ui-fg);
    }
    .seg button[aria-pressed="true"] {
      background: var(--ui-seg-active);
      color: var(--ui-fg);
      border-color: var(--ui-seg-active-border);
      box-shadow: var(--ui-seg-active-shadow);
    }
    .seg button:disabled,
    .seg button[aria-disabled="true"] {
      opacity: 0.45;
      cursor: not-allowed;
    }

    /* Buttons */
    .btn-bar {
      display: flex;
      gap: 6px;
      margin-top: 8px;
    }
    .btn {
      flex: 1;
      min-width: 0;
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid var(--ui-border);
      background: var(--ui-btn-bg);
      color: var(--ui-fg);
      font: inherit;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .btn:hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--ui-btn-hover);
      border-color: var(--ui-border-strong);
    }
    .btn:active:not(:disabled):not([aria-disabled="true"]) {
      background: var(--ui-btn-active);
    }
    .btn:disabled,
    .btn[aria-disabled="true"] {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .btn-sm {
      flex: 0 0 auto;
      padding: 2px 7px;
      font-size: 11px;
      border-radius: 6px;
    }
    .btn-ghost {
      flex: 0 0 auto;
      padding: 2px 6px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--ui-muted);
      font: inherit;
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 0.12s ease, color 0.12s ease;
    }
    .btn-ghost:hover:not(:disabled):not([aria-disabled="true"]) {
      background: var(--ui-btn-hover);
      color: var(--ui-fg);
    }
    .btn-ghost:disabled,
    .btn-ghost[aria-disabled="true"] {
      opacity: 0.42;
      cursor: not-allowed;
    }
    .btn[data-confirm="1"] {
      background: var(--ui-err-bg);
      border-color: var(--ui-err-border);
      color: var(--ui-err);
    }

    /* Persistent live summary & sessions list */
    .live-summary {
      margin-top: 9px;
      padding-top: 8px;
      border-top: 1px solid var(--ui-border);
      font-size: 11px;
      color: var(--ui-muted);
      font-variant-numeric: tabular-nums;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .sessions-wrap {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--ui-border);
    }
    .sessions-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 5px;
    }
    .sessions-title {
      font-size: 11px;
      font-weight: 500;
      color: var(--ui-muted);
    }
    .session-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .session-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 7px;
      border-radius: 8px;
      background: var(--ui-seg);
      border: 1px solid var(--ui-border);
    }
    .session-main {
      min-width: 0;
      flex: 1;
    }
    .session-top {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .session-id {
      font-family: var(--ui-mono);
      font-size: 11px;
      color: var(--ui-fg);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 120px;
    }
    .session-round {
      font-family: var(--ui-mono);
      font-size: 10.5px;
      color: var(--ui-muted);
      font-variant-numeric: tabular-nums;
    }
    .status-chip {
      display: inline-flex;
      align-items: center;
      padding: 0 5px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 500;
      line-height: 1.55;
      border: 1px solid var(--ui-border);
      background: var(--ui-card);
      color: var(--ui-muted);
    }
    .status-chip[data-status="active"] {
      color: var(--ui-violet-text);
      background: var(--ui-violet-soft);
      border-color: var(--ui-violet-border);
    }
    .status-chip[data-status="paused"] {
      color: var(--ui-warn);
      background: var(--ui-warn-bg);
      border-color: var(--ui-warn-border);
    }
    .status-chip[data-status="halted"] {
      color: var(--ui-err);
      background: var(--ui-err-bg);
      border-color: var(--ui-err-border);
    }
    .session-goal {
      font-size: 10.5px;
      color: var(--ui-fg);
      opacity: 0.82;
      margin-top: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .session-reason {
      font-size: 10.5px;
      color: var(--ui-muted);
      margin-top: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .session-actions {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .sessions-more {
      font-size: 10.5px;
      color: var(--ui-muted);
      margin-top: 4px;
      text-align: right;
    }

    /* Collapsible details (Diagnostics & Security) */
    details.panel-details {
      background: var(--ui-card);
      border: 1px solid var(--ui-border);
      border-radius: 12px;
      margin-bottom: 10px;
      overflow: hidden;
    }
    details.panel-details > summary {
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 12px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 500;
      color: var(--ui-muted);
      user-select: none;
      transition: background-color 0.12s ease, color 0.12s ease;
    }
    details.panel-details > summary::-webkit-details-marker { display: none; }
    details.panel-details > summary:hover {
      background: var(--ui-btn-bg);
      color: var(--ui-fg);
    }
    details.panel-details > summary::after {
      content: "▸";
      font-size: 10px;
      color: var(--ui-muted);
      transition: transform 0.14s ease;
    }
    details.panel-details[open] > summary::after {
      transform: rotate(90deg);
    }
    .details-body {
      padding: 2px 12px 11px;
      border-top: 1px solid var(--ui-border);
    }
    .diag-grid {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 4px 10px;
      margin: 8px 0 0;
      font-size: 11px;
    }
    .diag-grid dt {
      color: var(--ui-muted);
      white-space: nowrap;
    }
    .diag-grid dd {
      margin: 0;
      font-family: var(--ui-mono);
      font-size: 10.5px;
      color: var(--ui-fg);
      text-align: right;
      overflow-wrap: anywhere;
      word-break: normal;
    }
    .diag-row-stack {
      grid-column: 1 / -1;
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin-top: 2px;
      padding-top: 5px;
      border-top: 1px solid var(--ui-border);
    }
    .diag-row-stack dd {
      text-align: left;
      width: 100%;
    }
    .diag-grid dd[data-state="ok"] { color: var(--ui-ok); }
    .diag-grid dd[data-state="err"] { color: var(--ui-err); }
    .diag-grid dd[data-state="warn"] { color: var(--ui-warn); }
    .diag-actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 9px;
    }
    .trust-list {
      margin: 8px 0 0;
      padding-left: 16px;
      color: var(--ui-muted);
      font-size: 11.5px;
      line-height: 1.48;
    }
    .trust-list li { margin: 3px 0; }
    .prefs-divider {
      border-top: 1px solid var(--ui-border);
      margin-top: 10px;
      padding-top: 4px;
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <main class="shell">
    <header class="header">
      <div class="brand">
        <img class="brand-logo" src="/logo.svg" width="22" height="22" alt="">
        <div class="brand-text">
          <h1 class="title" id="uiTitle">Codex Effort Slider</h1>
          <div class="sub" id="uiSub">v${PLUGIN_VERSION}</div>
        </div>
      </div>
      <span class="pill" id="statusPill" data-ok="0"><span class="dot" aria-hidden="true"></span><span id="statusText">Loading</span></span>
    </header>

    <div class="banner" id="feedbackBanner" role="status" aria-live="polite" hidden>
      <span class="banner-msg" id="feedbackMsg"></span>
      <button type="button" class="btn btn-sm" id="btnRetry" hidden>Retry</button>
    </div>

    <section id="loadingView" aria-busy="true">
      <div class="skeleton-card">
        <div class="skel-line skel-w45"></div>
        <div class="skel-line skel-w100"></div>
      </div>
      <div class="skeleton-card">
        <div class="skel-line skel-w45"></div>
        <div class="skel-line skel-w70"></div>
        <div class="skel-line skel-w100"></div>
      </div>
    </section>

    <div id="appBody" hidden>
      <section class="card" id="masterCard">
        <div class="row">
          <label class="row-label" for="swEnabled" id="lblEnabled"></label>
          <input type="checkbox" role="switch" aria-checked="true" class="switch" id="swEnabled" checked>
        </div>
        <div class="btn-bar">
          <button type="button" class="btn" id="btnSync"></button>
          <button type="button" class="btn" id="btnReset" data-confirm="0"></button>
        </div>
        <div class="launch-tip" id="launchTip" hidden></div>
      </section>

      <section class="card card-persistent" id="persistentCard" data-active="0">
        <div class="section-head">
          <h2 class="section-title" id="lblPersistentTitle"></h2>
          <span class="pill-persistent" id="persistentBadge">∞</span>
        </div>
        <p class="hint" id="lblPersistentHint"></p>
        <div class="row">
          <label class="row-label" for="swPersistent" id="lblPersistentActive"></label>
          <input type="checkbox" role="switch" aria-checked="false" class="switch violet" id="swPersistent">
        </div>
        <div class="row">
          <label class="row-label" for="swEnablePersistent" id="lblPersistentEntry"></label>
          <input type="checkbox" role="switch" aria-checked="true" class="switch" id="swEnablePersistent" checked>
        </div>
        <div class="group-label" id="lblStrategyTitle"></div>
        <div id="strategySegHost"></div>
        <p class="sub-caption" id="lblStrategyHint"></p>
        <div class="group-label" id="lblCapTitle"></div>
        <div id="capSegHost"></div>
        <div class="live-summary" id="persistentSummary"></div>
        <div class="sessions-wrap" id="sessionsSection" hidden>
          <div class="sessions-head">
            <span class="sessions-title" id="lblSessionsTitle"></span>
            <button type="button" class="btn-ghost" id="btnClearInactive" hidden></button>
          </div>
          <div class="session-list" id="sessionsList"></div>
          <div class="sessions-more" id="sessionsMore" hidden></div>
        </div>
      </section>

      <section class="card" id="prefsCard">
        <div class="group-label" id="lblEntryTitle"></div>
        <div id="entrySegHost"></div>
        <div class="group-label" id="lblMotionTitle"></div>
        <div id="motionSegHost"></div>
        <div class="group-label" id="lblTicksTitle"></div>
        <div id="ticksSegHost"></div>
        <div class="group-label" id="lblLangTitle"></div>
        <div id="langSegHost"></div>
        <div class="prefs-divider" id="prefsTogglesHost"></div>
      </section>

      <details class="panel-details" id="diagDetails">
        <summary id="lblDiagSummary"></summary>
        <div class="details-body">
          <dl class="diag-grid" id="diagGrid"></dl>
          <div class="diag-actions">
            <button type="button" class="btn btn-sm" id="btnCopyStatus"></button>
          </div>
        </div>
      </details>

      <details class="panel-details" id="trustDetails">
        <summary id="lblTrustSummary"></summary>
        <div class="details-body">
          <ul class="trust-list" id="trustList"></ul>
        </div>
      </details>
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

    const MAX_VISIBLE_SESSIONS = 5;
    const RESET_CONFIRM_MS = 4000;
    const POLL_MS = 4000;

    const COPY = {
      'zh-CN': {
        loading: '加载中',
        errorStatus: '未连接',
        retry: '重试',
        authError: '侧边栏令牌无效或已过期，请刷新 Aux Pane。',
        networkError: '无法连接本地 sidecar 服务，请重试。',
        saveError: msg => '保存失败：' + (msg || '未知错误'),
        sessionError: msg => '会话操作失败：' + (msg || '未知错误'),
        syncOk: n => n > 0 ? ('已同步 · ' + n + ' 个窗口') : '已同步 · 未检测到调试端口',
        syncBusy: '同步中...',
        syncError: msg => '同步失败：' + (msg || '未知错误'),
        resetConfirm: '确认恢复？',
        resetDone: '已恢复默认设置',
        enabled: '启用 Codex 思考条',
        sync: '重新同步窗口',
        reset: '恢复默认',
        connected: n => n + ' 个窗口',
        waiting: '等待端口',
        launchTipDarwin: '未检测到本地调试端口：建议安装 agy-powertools，或在终端运行 open -a "Antigravity" --args --remote-debugging-port=0 启动。',
        launchTipOther: '未检测到本地调试端口：建议安装 agy-powertools，或使用 --remote-debugging-port=0 参数启动 Antigravity。',
        persistentTitle: '持续模式',
        persistentHint: '通过隔离屏障确认进入，锁定最高原生档位并由官方 hooks.json 驱动每轮「重审初始目标 + 挖掘潜在需求 + 严厉自我批评 + 重定下一终点」，绝不机械续写。',
        persistentActive: '启用 ∞ 持续迭代循环',
        persistentEntry: '在滑块旁显示隔离 ∞ 入口',
        persistentOn: r => r > 0 ? ('∞ 运行中 · ' + r + ' 轮') : '∞ 已就绪',
        persistentOff: '∞ 待命',
        strategyTitle: '自审策略',
        strategyOpts: [['recursive', '目标重审'], ['strict-verify', '严格证伪'], ['ui-polish', '体验打磨']],
        strategyHints: {
          recursive: '每轮跳出上文，对照用户初始要求与潜在诉求严厉批评已做成果，锁定最关键缺口为下一终点。',
          'strict-verify': '用反例与真实测试无情证伪当前实现，深挖边界漏洞、异常路径与测试盲区直至闭环。',
          'ui-polish': '以挑剔真实用户视角审视视觉层级、物理手感、明暗对比、微交互与无障碍完成度。',
        },
        capTitle: '轮次上限',
        capOpts: [[0, '不限'], [5, '5 轮'], [15, '15 轮'], [30, '30 轮']],
        summary: (s, rel) => {
          const parts = [
            (s.activeSessions || 0) + ' 个活跃',
            (s.totalRounds || 0) + ' 轮',
          ];
          if (rel) parts.push(rel);
          if (s.pausedSessions > 0) parts.push(s.pausedSessions + ' 已暂停');
          if (s.haltedSessions > 0) parts.push(s.haltedSessions + ' 已熔断');
          if (s.cancelledSessions > 0) parts.push(s.cancelledSessions + ' 已取消');
          return parts.join(' · ');
        },
        justNow: '刚刚',
        secAgo: n => n + ' 秒前',
        minAgo: n => n + ' 分钟前',
        hrAgo: n => n + ' 小时前',
        sessionsTitle: n => '会话 (' + n + ')',
        clearInactive: '清理非活跃',
        clearDone: n => '已清理 ' + n + ' 个会话',
        moreSessions: n => '另有 ' + n + ' 个会话',
        statusLabels: { active: '运行中', paused: '已暂停', halted: '已熔断', cancelled: '已取消', idle: '就绪', previous: '历史' },
        reasonLabels: {
          user_paused: '已在侧边栏暂停',
          resumed: '已恢复迭代',
          reset: '已重置轮次',
          rapid_spin: '连续快速触发熔断',
          sustained_spin: '频率过快保护熔断',
          slow_loop: '频率过快保护熔断',
          quota_exhausted: '额度耗尽停止',
          runtime_error: '运行错误停止',
          missing_reason: '缺少停止原因（安全暂停）',
          user_cancel: '用户手动停止',
          max_rounds: '已达轮次上限',
          continuing: '继续迭代中',
        },
        reasonPrefixes: { hard_stop: '强制停止：', unknown_reason: '未识别原因：' },
        actPause: '暂停',
        actResume: '恢复',
        actReset: '重置',
        sessionActionDone: { pause: '已暂停会话', resume: '已恢复会话', reset: '已重置会话' },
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
          ['showQuotaWarning', '最高档额度消耗提示'],
          ['showSelectEffortLabel', '展开时按钮显示「选择强度」'],
          ['rememberPerModelEffort', '按模型记住上次思考强度'],
        ],
        diagTitle: '诊断信息',
        diagCopy: '复制状态',
        diagCopied: '已复制',
        diagCopyFail: '复制失败',
        diagKeys: [
          ['nodeVersion', 'Node'],
          ['hasWebSocket', 'WebSocket'],
          ['bridgeConnected', 'CDP 连接'],
          ['watcherActive', '配置监听'],
          ['candidatePortCount', '候选端口'],
          ['uptimeMs', '运行时长'],
          ['lastError', '最近错误'],
          ['settingsHealth', '设置文件'],
          ['sessionsHealth', '会话文件'],
          ['dataDir', '数据目录'],
        ],
        yes: '是',
        no: '否',
        none: '无',
        trustTitle: '安全与非侵入边界',
        trustItems: [
          '不修改客户端安装文件或 app.asar，仅通过本机 127.0.0.1 CDP 渲染界面',
          '持续模式依赖官方插件 hooks.json（PreInvocation + Stop），尊重用户停止、子智能体与额度耗尽信号',
          '零外网请求、零 API 代理拦截、零账号凭据/Token 读取',
          '纯 DOM API 渲染，停用即还原原生界面；Shift+点击随时打开原生菜单',
        ],
      },
      en: {
        loading: 'Loading',
        errorStatus: 'Offline',
        retry: 'Retry',
        authError: 'Sidecar token rejected or expired. Reload the Aux Pane.',
        networkError: 'Unable to reach local sidecar service. Please retry.',
        saveError: msg => 'Save failed: ' + (msg || 'Unknown error'),
        sessionError: msg => 'Session action failed: ' + (msg || 'Unknown error'),
        syncOk: n => n > 0 ? ('Synced · ' + n + ' window(s)') : 'Synced · no DevTools port found',
        syncBusy: 'Syncing...',
        syncError: msg => 'Sync failed: ' + (msg || 'Unknown error'),
        resetConfirm: 'Confirm reset?',
        resetDone: 'Defaults restored',
        enabled: 'Enable Codex Effort Slider',
        sync: 'Re-sync Windows',
        reset: 'Reset Defaults',
        connected: n => n === 1 ? '1 window' : (n + ' windows'),
        waiting: 'Waiting',
        launchTipDarwin: 'No local DevTools port detected: install agy-powertools, or launch via open -a "Antigravity" --args --remote-debugging-port=0.',
        launchTipOther: 'No local DevTools port detected: install agy-powertools, or launch Antigravity with --remote-debugging-port=0.',
        persistentTitle: 'Persistent Mode',
        persistentHint: 'Protected by an isolation barrier; locks the highest native effort and runs official hooks.json rounds that re-audit the user’s initial & latent intent, harshly critique completed work, and re-target the next finish line.',
        persistentActive: 'Arm ∞ goal re-audit loop',
        persistentEntry: 'Show isolated ∞ entry beside rail',
        persistentOn: r => r > 0 ? ('∞ Active · ' + r + 'r') : '∞ Armed',
        persistentOff: '∞ Standby',
        strategyTitle: 'Audit Strategy',
        strategyOpts: [['recursive', 'Goal Audit'], ['strict-verify', 'Strict Verify'], ['ui-polish', 'UI Polish']],
        strategyHints: {
          recursive: 'Steps back from prior output, re-examines initial & implicit goals, harshly critiques flaws, and sets the next real finish line.',
          'strict-verify': 'Ruthlessly tries to falsify current work with tests, edge cases, and verification checks until clean.',
          'ui-polish': 'Critiques visual craft, tactile motion, contrast, layout rhythm, and a11y like a demanding real user.',
        },
        capTitle: 'Round Cap',
        capOpts: [[0, 'Unlimited'], [5, '5'], [15, '15'], [30, '30']],
        summary: (s, rel) => {
          const parts = [
            (s.activeSessions || 0) + ' active',
            (s.totalRounds || 0) + ' rounds',
          ];
          if (rel) parts.push(rel);
          if (s.pausedSessions > 0) parts.push(s.pausedSessions + ' paused');
          if (s.haltedSessions > 0) parts.push(s.haltedSessions + ' halted');
          if (s.cancelledSessions > 0) parts.push(s.cancelledSessions + ' cancelled');
          return parts.join(' · ');
        },
        justNow: 'just now',
        secAgo: n => n + 's ago',
        minAgo: n => n + 'm ago',
        hrAgo: n => n + 'h ago',
        sessionsTitle: n => 'Sessions (' + n + ')',
        clearInactive: 'Clear inactive',
        clearDone: n => 'Cleared ' + n + ' session(s)',
        moreSessions: n => '+' + n + ' more',
        statusLabels: { active: 'active', paused: 'paused', halted: 'halted', cancelled: 'cancelled', idle: 'idle', previous: 'previous' },
        reasonLabels: {
          user_paused: 'Paused from Aux Pane',
          resumed: 'Resumed',
          reset: 'Round counter reset',
          rapid_spin: 'Rapid-spin guard halted',
          sustained_spin: 'Rate guard halted',
          slow_loop: 'Rate guard halted',
          quota_exhausted: 'Stopped on quota limit',
          runtime_error: 'Stopped on runtime error',
          missing_reason: 'Missing stop reason (safe halt)',
          user_cancel: 'Cancelled by user',
          max_rounds: 'Reached round cap',
          continuing: 'Continuing',
        },
        reasonPrefixes: { hard_stop: 'Stopped: ', unknown_reason: 'Unknown reason: ' },
        actPause: 'Pause',
        actResume: 'Resume',
        actReset: 'Reset',
        sessionActionDone: { pause: 'Session paused', resume: 'Session resumed', reset: 'Session reset' },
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
          ['showQuotaWarning', 'Top-tier quota notice'],
          ['showSelectEffortLabel', '"Select effort" pill while open'],
          ['rememberPerModelEffort', 'Remember effort per model'],
        ],
        diagTitle: 'Diagnostics',
        diagCopy: 'Copy status',
        diagCopied: 'Copied',
        diagCopyFail: 'Copy failed',
        diagKeys: [
          ['nodeVersion', 'Node'],
          ['hasWebSocket', 'WebSocket'],
          ['bridgeConnected', 'CDP bridge'],
          ['watcherActive', 'Watcher'],
          ['candidatePortCount', 'Port files'],
          ['uptimeMs', 'Uptime'],
          ['lastError', 'Last error'],
          ['settingsHealth', 'Settings'],
          ['sessionsHealth', 'Sessions'],
          ['dataDir', 'Data dir'],
        ],
        yes: 'Yes',
        no: 'No',
        none: 'None',
        trustTitle: 'Security Boundaries',
        trustItems: [
          'Zero client binary edits; attaches via local 127.0.0.1 loopback CDP only',
          'Persistent Mode uses official hooks.json (PreInvocation + Stop), honoring user cancel, subagents, and quota limits',
          'Zero outbound network calls, zero API interception, zero OAuth/token access',
          'Pure safe DOM API with clean teardown on disable; Shift+Click opens native menu',
        ],
      },
    };

    const $ = id => document.getElementById(id);
    const ui = {
      title: $('uiTitle'),
      sub: $('uiSub'),
      statusPill: $('statusPill'),
      statusText: $('statusText'),
      banner: $('feedbackBanner'),
      bannerMsg: $('feedbackMsg'),
      btnRetry: $('btnRetry'),
      loadingView: $('loadingView'),
      appBody: $('appBody'),
      masterCard: $('masterCard'),
      lblEnabled: $('lblEnabled'),
      swEnabled: $('swEnabled'),
      btnSync: $('btnSync'),
      btnReset: $('btnReset'),
      launchTip: $('launchTip'),
      persistentCard: $('persistentCard'),
      lblPersistentTitle: $('lblPersistentTitle'),
      persistentBadge: $('persistentBadge'),
      lblPersistentHint: $('lblPersistentHint'),
      lblPersistentActive: $('lblPersistentActive'),
      swPersistent: $('swPersistent'),
      lblPersistentEntry: $('lblPersistentEntry'),
      swEnablePersistent: $('swEnablePersistent'),
      lblStrategyTitle: $('lblStrategyTitle'),
      strategySegHost: $('strategySegHost'),
      lblStrategyHint: $('lblStrategyHint'),
      lblCapTitle: $('lblCapTitle'),
      capSegHost: $('capSegHost'),
      persistentSummary: $('persistentSummary'),
      sessionsSection: $('sessionsSection'),
      lblSessionsTitle: $('lblSessionsTitle'),
      btnClearInactive: $('btnClearInactive'),
      sessionsList: $('sessionsList'),
      sessionsMore: $('sessionsMore'),
      prefsCard: $('prefsCard'),
      lblEntryTitle: $('lblEntryTitle'),
      entrySegHost: $('entrySegHost'),
      lblMotionTitle: $('lblMotionTitle'),
      motionSegHost: $('motionSegHost'),
      lblTicksTitle: $('lblTicksTitle'),
      ticksSegHost: $('ticksSegHost'),
      lblLangTitle: $('lblLangTitle'),
      langSegHost: $('langSegHost'),
      prefsTogglesHost: $('prefsTogglesHost'),
      diagDetails: $('diagDetails'),
      lblDiagSummary: $('lblDiagSummary'),
      diagGrid: $('diagGrid'),
      btnCopyStatus: $('btnCopyStatus'),
      trustDetails: $('trustDetails'),
      lblTrustSummary: $('lblTrustSummary'),
      trustList: $('trustList'),
    };

    let state = null;
    let disposed = false;
    let pollTimer = null;
    let pollInFlight = false;
    let activePollAbort = null;
    let settingsSeq = 0;
    let resetConfirming = false;
    let resetTimer = null;
    let feedbackTimer = null;
    let copyTimer = null;
    let copyState = '';
    let syncBusy = false;
    let loadError = null;
    let lastRenderedSig = '';
    let lastRelTimeText = '';
    const pendingKeys = new Set();
    const sessionRowMap = new Map();
    const diagValueNodes = new Map();
    const toggleRefs = [];
    const trustItemNodes = [];
    const segRefs = {};

    function el(tag, attrs, text) {
      const n = document.createElement(tag);
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
          if (k === 'className') n.className = v;
          else if (v !== null && v !== undefined) n.setAttribute(k, String(v));
        }
      }
      if (text !== undefined) n.textContent = text;
      return n;
    }

    function guessInitialLang() {
      const nav = String(navigator.language || '').toLowerCase();
      return nav.startsWith('zh') ? 'zh-CN' : 'en';
    }

    function currentLang() {
      const eff = state?.config?.effectiveLanguage;
      if (eff === 'en' || eff === 'zh-CN') return eff;
      return guessInitialLang();
    }

    function copy() {
      return COPY[currentLang()] || COPY.en;
    }

    function parseRgb(str) {
      const s = String(str || '').trim().toLowerCase();
      if (!s || s === 'transparent') return null;
      const m = /^rgba?\\(\\s*(\\d+)(?:\\s*,\\s*|\\s+)(\\d+)(?:\\s*,\\s*|\\s+)(\\d+)(?:\\s*(?:,|\\/)\\s*([\\d.]+%?))?\\s*\\)$/.exec(s);
      if (!m) return null;
      if (m[4] !== undefined) {
        const alpha = m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
        if (!Number.isFinite(alpha) || alpha <= 0.05) return null;
      }
      return [Number(m[1]), Number(m[2]), Number(m[3])];
    }

    function hasExplicitHostTheme() {
      const root = document.documentElement;
      const body = document.body;
      const check = node => node && (
        node.hasAttribute('data-theme') ||
        node.hasAttribute('data-agy-theme') ||
        node.classList.contains('dark') ||
        node.classList.contains('light') ||
        node.classList.contains('vscode-dark') ||
        node.classList.contains('vscode-light') ||
        node.classList.contains('vscode-high-contrast') ||
        node.classList.contains('vs-dark')
      );
      return check(root) || check(body);
    }

    function syncDetectedTheme() {
      const root = document.documentElement;
      if (hasExplicitHostTheme()) {
        root.removeAttribute('data-detected-theme');
        return;
      }
      try {
        const bg = getComputedStyle(document.body).backgroundColor;
        const rgb = parseRgb(bg);
        if (!rgb) return;
        const luma = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
        root.setAttribute('data-detected-theme', luma < 0.45 ? 'dark' : 'light');
      } catch {}
    }

    function formatRelativeTime(iso) {
      if (!iso) return '';
      const ts = Date.parse(iso);
      if (!Number.isFinite(ts)) return '';
      const c = copy();
      const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
      if (diffSec < 15) return c.justNow;
      if (diffSec < 60) return c.secAgo(diffSec);
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return c.minAgo(diffMin);
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 48) return c.hrAgo(diffHr);
      return String(iso).slice(0, 10);
    }

    function formatUptime(ms) {
      const sec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
      if (sec < 60) return sec + 's';
      const min = Math.floor(sec / 60);
      if (min < 60) return min + 'm ' + (sec % 60) + 's';
      const hr = Math.floor(min / 60);
      return hr + 'h ' + (min % 60) + 'm';
    }

    function showFeedback(tone, message, { sticky = false, showRetry = false } = {}) {
      if (feedbackTimer) {
        clearTimeout(feedbackTimer);
        feedbackTimer = null;
      }
      if (!message) {
        ui.banner.hidden = true;
        ui.bannerMsg.textContent = '';
        ui.btnRetry.hidden = true;
        return;
      }
      ui.banner.setAttribute('data-tone', tone || 'info');
      ui.bannerMsg.textContent = message;
      ui.btnRetry.hidden = !showRetry;
      ui.btnRetry.textContent = copy().retry;
      ui.banner.hidden = false;
      if (!sticky) {
        feedbackTimer = setTimeout(() => {
          feedbackTimer = null;
          if (!loadError) ui.banner.hidden = true;
        }, tone === 'error' ? 5000 : 2600);
      }
    }

    function setBusy(elNode, busy) {
      if (!elNode) return;
      if (busy) {
        elNode.setAttribute('aria-busy', 'true');
        elNode.setAttribute('data-busy', '1');
      } else {
        elNode.removeAttribute('aria-busy');
        elNode.removeAttribute('data-busy');
      }
    }

    function setSwitchValue(sw, checked, disabled, busy = false) {
      const next = Boolean(checked);
      if (sw.checked !== next) sw.checked = next;
      const aria = next ? 'true' : 'false';
      if (sw.getAttribute('aria-checked') !== aria) sw.setAttribute('aria-checked', aria);
      sw.disabled = Boolean(disabled);
      if (!disabled && busy) sw.setAttribute('aria-disabled', 'true');
      else sw.removeAttribute('aria-disabled');
      setBusy(sw, busy);
    }

    function cancelResetConfirm() {
      if (resetTimer) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }
      if (resetConfirming) {
        resetConfirming = false;
        updateResetButton();
      }
    }

    function updateResetButton() {
      const c = copy();
      ui.btnReset.setAttribute('data-confirm', resetConfirming ? '1' : '0');
      const nextText = resetConfirming ? c.resetConfirm : c.reset;
      if (ui.btnReset.textContent !== nextText) ui.btnReset.textContent = nextText;
      ui.btnReset.disabled = !state || pendingKeys.has('reset');
    }

    function buildSegControl(host, groupKey, opts, className, onSelect) {
      const group = el('div', { className: className || 'seg', role: 'group' });
      const buttons = opts.map(([val, label]) => {
        const btn = el('button', { type: 'button', 'aria-pressed': 'false' }, label);
        btn.addEventListener('click', () => {
          if (btn.disabled || btn.getAttribute('aria-disabled') === 'true' || pendingKeys.has(groupKey)) return;
          onSelect(val, btn);
        });
        group.appendChild(btn);
        return { val, btn };
      });
      host.appendChild(group);
      segRefs[groupKey] = { group, buttons };
    }

    function patchSegControl(groupKey, ariaLabel, opts, currentVal, disabled) {
      const ref = segRefs[groupKey];
      if (!ref) return;
      if (ref.group.getAttribute('aria-label') !== ariaLabel) {
        ref.group.setAttribute('aria-label', ariaLabel);
      }
      const busy = pendingKeys.has(groupKey);
      for (let i = 0; i < ref.buttons.length; i += 1) {
        const item = ref.buttons[i];
        const label = opts[i] ? opts[i][1] : '';
        if (item.btn.textContent !== label) item.btn.textContent = label;
        const pressed = currentVal === item.val ? 'true' : 'false';
        if (item.btn.getAttribute('aria-pressed') !== pressed) item.btn.setAttribute('aria-pressed', pressed);
        const softDis = disabled || busy;
        if (disabled) {
          item.btn.disabled = true;
          item.btn.removeAttribute('aria-disabled');
        } else {
          item.btn.disabled = false;
          if (softDis) item.btn.setAttribute('aria-disabled', 'true');
          else item.btn.removeAttribute('aria-disabled');
        }
        setBusy(item.btn, busy);
      }
    }

    function initDom() {
      const c = copy();
      ui.statusText.textContent = c.loading;
      document.documentElement.lang = currentLang();

      buildSegControl(ui.strategySegHost, 'persistentStrategy', c.strategyOpts, 'seg', val => {
        savePatch({ persistentStrategy: val }, { controlKey: 'persistentStrategy', optimistic: { persistentStrategy: val } });
      });
      buildSegControl(ui.capSegHost, 'persistentMaxRounds', c.capOpts, 'seg seg-4', val => {
        savePatch({ persistentMaxRounds: val }, { controlKey: 'persistentMaxRounds', optimistic: { persistentMaxRounds: val } });
      });
      buildSegControl(ui.entrySegHost, 'entryMode', c.entryOpts, 'seg', val => {
        savePatch({ entryMode: val }, { controlKey: 'entryMode', optimistic: { entryMode: val } });
      });
      buildSegControl(ui.motionSegHost, 'motion', c.motionOpts, 'seg', val => {
        savePatch({ motion: val }, { controlKey: 'motion', optimistic: { motion: val } });
      });
      buildSegControl(ui.ticksSegHost, 'reachedTicks', c.ticksOpts, 'seg', val => {
        savePatch({ reachedTicks: val }, { controlKey: 'reachedTicks', optimistic: { reachedTicks: val } });
      });
      buildSegControl(ui.langSegHost, 'language', c.langOpts, 'seg', val => {
        savePatch({ language: val }, { controlKey: 'language', optimistic: { language: val } });
      });

      for (const [key, label] of c.toggles) {
        const swId = 'sw-' + key;
        const row = el('div', { className: 'row' });
        const lbl = el('label', { className: 'row-label', for: swId }, label);
        const sw = el('input', { type: 'checkbox', role: 'switch', 'aria-checked': 'false', className: 'switch', id: swId });
        sw.addEventListener('change', () => {
          if (pendingKeys.has(key)) {
            sw.checked = Boolean(state?.config?.[key]);
            return;
          }
          const nextVal = Boolean(sw.checked);
          savePatch({ [key]: nextVal }, { controlKey: key, controlEl: sw, optimistic: { [key]: nextVal } });
        });
        row.appendChild(lbl);
        row.appendChild(sw);
        ui.prefsTogglesHost.appendChild(row);
        toggleRefs.push({ key, lbl, sw });
      }

      for (const [key, label] of c.diagKeys) {
        const dt = el('dt', null, label);
        const dd = el('dd', null, '-');
        if (key === 'dataDir') {
          const stack = el('div', { className: 'diag-row-stack' });
          stack.appendChild(dt);
          stack.appendChild(dd);
          ui.diagGrid.appendChild(stack);
        } else {
          ui.diagGrid.appendChild(dt);
          ui.diagGrid.appendChild(dd);
        }
        diagValueNodes.set(key, { dt, dd });
      }

      for (let i = 0; i < c.trustItems.length; i += 1) {
        const li = el('li', null, c.trustItems[i]);
        ui.trustList.appendChild(li);
        trustItemNodes.push(li);
      }

      ui.swEnabled.addEventListener('change', () => {
        if (pendingKeys.has('enabled')) {
          ui.swEnabled.checked = state?.config?.enabled !== false;
          return;
        }
        const nextVal = Boolean(ui.swEnabled.checked);
        savePatch({ enabled: nextVal }, { controlKey: 'enabled', controlEl: ui.swEnabled, optimistic: { enabled: nextVal } });
      });

      ui.swPersistent.addEventListener('change', () => {
        if (pendingKeys.has('persistentMode')) {
          ui.swPersistent.checked = Boolean(state?.config?.enablePersistentMode && state?.config?.persistentMode);
          return;
        }
        const nextVal = Boolean(ui.swPersistent.checked);
        savePatch({ persistentMode: nextVal }, { controlKey: 'persistentMode', controlEl: ui.swPersistent, optimistic: { persistentMode: nextVal } });
      });

      ui.swEnablePersistent.addEventListener('change', () => {
        if (pendingKeys.has('enablePersistentMode')) {
          ui.swEnablePersistent.checked = state?.config?.enablePersistentMode !== false;
          return;
        }
        const nextVal = Boolean(ui.swEnablePersistent.checked);
        const optimistic = nextVal ? { enablePersistentMode: true } : { enablePersistentMode: false, persistentMode: false };
        savePatch({ enablePersistentMode: nextVal }, { controlKey: 'enablePersistentMode', controlEl: ui.swEnablePersistent, optimistic });
      });

      ui.btnSync.addEventListener('click', handleSync);
      ui.btnReset.addEventListener('click', handleResetClick);
      ui.btnReset.addEventListener('keydown', ev => {
        if (ev.key === 'Escape' && resetConfirming) {
          ev.preventDefault();
          cancelResetConfirm();
        }
      });
      ui.btnClearInactive.addEventListener('click', () => runSessionAction('clear-inactive'));
      ui.btnCopyStatus.addEventListener('click', handleCopyStatus);
      ui.btnRetry.addEventListener('click', () => {
        loadError = null;
        showFeedback('', '');
        poll({ force: true });
      });
      ui.diagDetails.addEventListener('toggle', () => {
        if (ui.diagDetails.open) renderDiagnostics();
      });

      syncDetectedTheme();
    }

    function createSessionRow(id) {
      const row = el('div', { className: 'session-row' });
      const main = el('div', { className: 'session-main' });
      const top = el('div', { className: 'session-top' });
      const idEl = el('span', { className: 'session-id' });
      const roundEl = el('span', { className: 'session-round' });
      const statusEl = el('span', { className: 'status-chip' });
      top.appendChild(idEl);
      top.appendChild(roundEl);
      top.appendChild(statusEl);
      const goalEl = el('div', { className: 'session-goal', hidden: '' });
      const reasonEl = el('div', { className: 'session-reason', hidden: '' });
      main.appendChild(top);
      main.appendChild(goalEl);
      main.appendChild(reasonEl);

      const actions = el('div', { className: 'session-actions' });
      const btnToggle = el('button', { type: 'button', className: 'btn-ghost' });
      const btnResetRow = el('button', { type: 'button', className: 'btn-ghost' });
      btnToggle.addEventListener('click', () => {
        const act = btnToggle.getAttribute('data-action');
        if (!act || btnToggle.disabled || btnToggle.getAttribute('aria-disabled') === 'true') return;
        runSessionAction(act, id);
      });
      btnResetRow.addEventListener('click', () => {
        if (btnResetRow.disabled || btnResetRow.getAttribute('aria-disabled') === 'true') return;
        runSessionAction('reset', id);
      });
      actions.appendChild(btnToggle);
      actions.appendChild(btnResetRow);

      row.appendChild(main);
      row.appendChild(actions);
      return { id, row, idEl, roundEl, statusEl, goalEl, reasonEl, btnToggle, btnResetRow };
    }

    function renderSessions(stats, cfg, masterEnabled) {
      const c = copy();
      const sessions = Array.isArray(stats?.sessions) ? stats.sessions : [];
      if (sessions.length === 0) {
        ui.sessionsSection.hidden = true;
        for (const ref of sessionRowMap.values()) ref.row.remove();
        sessionRowMap.clear();
        return;
      }
      ui.sessionsSection.hidden = false;
      const hasInactive = sessions.some(s => s.cancelled || s.paused || s.haltedReason || !s.isCurrentActivation);
      ui.lblSessionsTitle.textContent = c.sessionsTitle(sessions.length);
      ui.btnClearInactive.hidden = !hasInactive;
      ui.btnClearInactive.textContent = c.clearInactive;
      const clearBusy = pendingKeys.has('sess:clear-inactive');
      ui.btnClearInactive.disabled = !masterEnabled;
      if (clearBusy) ui.btnClearInactive.setAttribute('aria-disabled', 'true');
      else ui.btnClearInactive.removeAttribute('aria-disabled');
      setBusy(ui.btnClearInactive, clearBusy);

      const visible = sessions.slice(0, MAX_VISIBLE_SESSIONS);
      const visibleIds = new Set(visible.map(s => s.id));
      for (const [id, ref] of sessionRowMap.entries()) {
        if (!visibleIds.has(id)) {
          ref.row.remove();
          sessionRowMap.delete(id);
        }
      }

      const maxRounds = Number(cfg.persistentMaxRounds || 0);
      for (let i = 0; i < visible.length; i += 1) {
        const s = visible[i];
        let ref = sessionRowMap.get(s.id);
        if (!ref) {
          ref = createSessionRow(s.id);
          sessionRowMap.set(s.id, ref);
        }
        const label = s.displayId || s.id;
        if (ref.idEl.textContent !== label) ref.idEl.textContent = label;
        if (ref.idEl.getAttribute('title') !== s.id) ref.idEl.setAttribute('title', s.id);

        const roundText = (maxRounds > 0 && s.isCurrentActivation) ? ('R' + (s.rounds || 0) + '/' + maxRounds) : ('R' + (s.rounds || 0));
        if (ref.roundEl.textContent !== roundText) ref.roundEl.textContent = roundText;

        const status = s.status || 'idle';
        const statusText = c.statusLabels[status] || status;
        if (ref.statusEl.getAttribute('data-status') !== status) ref.statusEl.setAttribute('data-status', status);
        if (ref.statusEl.textContent !== statusText) ref.statusEl.textContent = statusText;

        const goalText = typeof s.initialGoal === 'string' && s.initialGoal.trim() ? s.initialGoal.trim() : '';
        if (goalText) {
          ref.goalEl.hidden = false;
          if (ref.goalEl.textContent !== goalText) ref.goalEl.textContent = goalText;
          ref.goalEl.setAttribute('title', goalText);
        } else {
          ref.goalEl.hidden = true;
          ref.goalEl.textContent = '';
          ref.goalEl.removeAttribute('title');
        }

        const rawReason = s.haltedReason || ((status === 'cancelled' || status === 'paused') ? s.lastStopReason : '');
        if (rawReason) {
          const reasonStr = String(rawReason);
          let reasonLabel = Object.hasOwn(c.reasonLabels, reasonStr) ? c.reasonLabels[reasonStr] : '';
          if (!reasonLabel) {
            const sep = reasonStr.indexOf(':');
            const prefix = sep > 0 ? reasonStr.slice(0, sep) : '';
            if (prefix && c.reasonPrefixes && Object.hasOwn(c.reasonPrefixes, prefix)) {
              reasonLabel = c.reasonPrefixes[prefix] + reasonStr.slice(sep + 1);
            } else {
              reasonLabel = reasonStr;
            }
          }
          ref.reasonEl.hidden = false;
          if (ref.reasonEl.textContent !== reasonLabel) ref.reasonEl.textContent = reasonLabel;
          ref.reasonEl.setAttribute('title', reasonStr);
          ref.statusEl.setAttribute('title', reasonLabel);
        } else {
          ref.reasonEl.hidden = true;
          ref.reasonEl.textContent = '';
          ref.statusEl.removeAttribute('title');
        }

        const rowBusy = pendingKeys.has('sess:' + s.id);
        if (s.isCurrentActivation && s.haltedReason !== 'max_rounds') {
          const canPause = status === 'active' || status === 'idle';
          const act = canPause ? 'pause' : 'resume';
          const actLabel = canPause ? c.actPause : c.actResume;
          ref.btnToggle.hidden = false;
          ref.btnToggle.setAttribute('data-action', act);
          if (ref.btnToggle.textContent !== actLabel) ref.btnToggle.textContent = actLabel;
          ref.btnToggle.disabled = !masterEnabled;
          if (rowBusy) ref.btnToggle.setAttribute('aria-disabled', 'true');
          else ref.btnToggle.removeAttribute('aria-disabled');
          setBusy(ref.btnToggle, rowBusy);
        } else {
          ref.btnToggle.hidden = true;
          ref.btnToggle.removeAttribute('data-action');
        }

        const showReset = Boolean(s.isCurrentActivation || (s.rounds || 0) > 0);
        ref.btnResetRow.hidden = !showReset;
        if (ref.btnResetRow.textContent !== c.actReset) ref.btnResetRow.textContent = c.actReset;
        ref.btnResetRow.disabled = !masterEnabled;
        if (rowBusy) ref.btnResetRow.setAttribute('aria-disabled', 'true');
        else ref.btnResetRow.removeAttribute('aria-disabled');
        setBusy(ref.btnResetRow, rowBusy);

        const currentChild = ui.sessionsList.children[i];
        if (currentChild !== ref.row) {
          ui.sessionsList.insertBefore(ref.row, currentChild || null);
        }
      }

      if (sessions.length > MAX_VISIBLE_SESSIONS) {
        ui.sessionsMore.hidden = false;
        ui.sessionsMore.textContent = c.moreSessions(sessions.length - MAX_VISIBLE_SESSIONS);
      } else {
        ui.sessionsMore.hidden = true;
      }
    }

    function renderDiagnostics() {
      const c = copy();
      ui.lblDiagSummary.textContent = c.diagTitle;
      const copyLabel = copyState === 'ok' ? c.diagCopied : (copyState === 'err' ? c.diagCopyFail : c.diagCopy);
      if (ui.btnCopyStatus.textContent !== copyLabel) ui.btnCopyStatus.textContent = copyLabel;

      if (!state) return;
      const d = state.diagnostics || {};
      const b = state.bridge || {};
      const vals = {
        nodeVersion: d.nodeVersion || '-',
        hasWebSocket: d.hasWebSocket ? c.yes : c.no,
        bridgeConnected: d.bridgeConnected ? c.yes : c.no,
        watcherActive: d.watcherActive ? c.yes : c.no,
        candidatePortCount: String(typeof b.candidatePortCount === 'number' ? b.candidatePortCount : 0),
        uptimeMs: formatUptime(d.uptimeMs),
        lastError: d.lastError ? String(d.lastError) : c.none,
        settingsHealth: d.settingsHealth || 'unknown',
        sessionsHealth: d.sessionsHealth || 'unknown',
        dataDir: d.dataDir || '-',
      };
      for (const [key, label] of c.diagKeys) {
        const ref = diagValueNodes.get(key);
        if (!ref) continue;
        if (ref.dt.textContent !== label) ref.dt.textContent = label;
        const text = vals[key] ?? '-';
        if (ref.dd.textContent !== text) ref.dd.textContent = text;
        let st = '';
        if (key === 'bridgeConnected' || key === 'hasWebSocket' || key === 'watcherActive') {
          st = d[key] ? 'ok' : (key === 'hasWebSocket' ? 'err' : '');
        } else if (key === 'settingsHealth' || key === 'sessionsHealth') {
          if (text === 'ok' || text === 'missing') st = text === 'ok' ? 'ok' : '';
          else st = 'warn';
        } else if (key === 'lastError' && d.lastError) {
          st = 'err';
        }
        if (st) ref.dd.setAttribute('data-state', st);
        else ref.dd.removeAttribute('data-state');
      }
    }

    function computeRenderSig() {
      if (!state) return 'empty';
      const cfg = state.config || {};
      const stats = state.persistentStats || {};
      const bridge = state.bridge || {};
      const diag = state.diagnostics || {};
      const sessionsArr = Array.isArray(stats.sessions) ? stats.sessions : [];
      const sessionsKey = sessionsArr.slice(0, MAX_VISIBLE_SESSIONS + 1)
        .map(s => [s.id, s.displayId, s.rounds, s.status, s.isCurrentActivation, s.haltedReason, s.lastStopReason, s.initialGoal || ''].join(':'))
        .join('|');
      return JSON.stringify([
        state.version,
        state.platform,
        cfg,
        bridge.connectedCount || 0,
        Boolean(bridge.watcherActive),
        bridge.candidatePortCount || 0,
        stats.activeSessions || 0,
        stats.totalRounds || 0,
        stats.pausedSessions || 0,
        stats.haltedSessions || 0,
        stats.cancelledSessions || 0,
        stats.lastRoundAt || '',
        sessionsArr.length,
        sessionsKey,
        diag.lastError || '',
        diag.settingsHealth || '',
        diag.sessionsHealth || '',
        diag.bridgeConnected || false,
        diag.watcherActive || false,
        diag.hasWebSocket || false,
        syncBusy,
        resetConfirming,
        copyState,
        Array.from(pendingKeys).sort().join(','),
      ]);
    }

    function render({ force = false } = {}) {
      if (!state) return;
      const sig = computeRenderSig();
      const rel = formatRelativeTime(state.persistentStats?.lastRoundAt);
      if (!force && sig === lastRenderedSig && rel === lastRelTimeText) {
        if (ui.diagDetails.open) renderDiagnostics();
        return;
      }
      lastRenderedSig = sig;
      lastRelTimeText = rel;

      ui.loadingView.hidden = true;
      ui.loadingView.setAttribute('aria-busy', 'false');
      ui.appBody.hidden = false;

      const cfg = state.config || {};
      const stats = state.persistentStats || { totalRounds: 0, activeSessions: 0, sessions: [] };
      const lang = currentLang();
      if (document.documentElement.lang !== lang) document.documentElement.lang = lang;
      const c = COPY[lang] || COPY.en;
      const masterEnabled = cfg.enabled !== false;

      if (state.version) ui.sub.textContent = 'v' + state.version;

      const conn = Number(state.bridge?.connectedCount || 0);
      ui.statusPill.setAttribute('data-ok', conn > 0 ? '1' : '0');
      ui.statusText.textContent = conn > 0 ? c.connected(conn) : c.waiting;
      ui.launchTip.hidden = conn > 0;
      ui.launchTip.textContent = state.platform === 'darwin' ? c.launchTipDarwin : c.launchTipOther;

      // Master controls
      ui.lblEnabled.textContent = c.enabled;
      setSwitchValue(ui.swEnabled, masterEnabled, false, pendingKeys.has('enabled'));
      ui.btnSync.textContent = syncBusy ? c.syncBusy : c.sync;
      if (syncBusy) ui.btnSync.setAttribute('aria-disabled', 'true');
      else ui.btnSync.removeAttribute('aria-disabled');
      setBusy(ui.btnSync, syncBusy);
      updateResetButton();

      // Persistent card
      const pEntry = cfg.enablePersistentMode !== false;
      const pActive = Boolean(masterEnabled && pEntry && cfg.persistentMode);
      ui.persistentCard.setAttribute('data-active', pActive ? '1' : '0');
      ui.persistentCard.setAttribute('data-disabled', masterEnabled ? '0' : '1');
      ui.lblPersistentTitle.textContent = c.persistentTitle;
      ui.lblPersistentHint.textContent = c.persistentHint;
      ui.persistentBadge.textContent = pActive ? c.persistentOn(Number(stats.totalRounds || 0)) : c.persistentOff;

      ui.lblPersistentActive.textContent = c.persistentActive;
      ui.lblPersistentActive.setAttribute('data-disabled', (masterEnabled && pEntry) ? '0' : '1');
      setSwitchValue(ui.swPersistent, Boolean(pEntry && cfg.persistentMode), !masterEnabled || !pEntry, pendingKeys.has('persistentMode'));

      ui.lblPersistentEntry.textContent = c.persistentEntry;
      ui.lblPersistentEntry.setAttribute('data-disabled', masterEnabled ? '0' : '1');
      setSwitchValue(ui.swEnablePersistent, pEntry, !masterEnabled, pendingKeys.has('enablePersistentMode'));

      const strategy = (cfg.persistentStrategy === 'strict-verify' || cfg.persistentStrategy === 'ui-polish')
        ? cfg.persistentStrategy
        : 'recursive';
      ui.lblStrategyTitle.textContent = c.strategyTitle;
      patchSegControl('persistentStrategy', c.strategyTitle, c.strategyOpts, strategy, !masterEnabled || !pEntry);
      ui.lblStrategyHint.textContent = c.strategyHints[strategy] || '';

      ui.lblCapTitle.textContent = c.capTitle;
      patchSegControl('persistentMaxRounds', c.capTitle, c.capOpts, Number(cfg.persistentMaxRounds || 0), !masterEnabled || !pEntry);

      ui.persistentSummary.textContent = c.summary(stats, rel);
      renderSessions(stats, cfg, masterEnabled);

      // Slider & appearance prefs
      ui.prefsCard.setAttribute('data-disabled', masterEnabled ? '0' : '1');
      ui.lblEntryTitle.textContent = c.entryMode;
      patchSegControl('entryMode', c.entryMode, c.entryOpts, cfg.entryMode || 'slider-first', !masterEnabled);
      ui.lblMotionTitle.textContent = c.motion;
      patchSegControl('motion', c.motion, c.motionOpts, cfg.motion || 'full', !masterEnabled);
      ui.lblTicksTitle.textContent = c.ticks;
      patchSegControl('reachedTicks', c.ticks, c.ticksOpts, cfg.reachedTicks || 'codex', !masterEnabled);
      // Keep Language interactive even when slider is disabled so users can always switch panel language
      ui.lblLangTitle.textContent = c.lang;
      patchSegControl('language', c.lang, c.langOpts, cfg.language || 'auto', false);

      for (let i = 0; i < toggleRefs.length; i += 1) {
        const ref = toggleRefs[i];
        const label = c.toggles[i] ? c.toggles[i][1] : ref.key;
        if (ref.lbl.textContent !== label) ref.lbl.textContent = label;
        ref.lbl.setAttribute('data-disabled', masterEnabled ? '0' : '1');
        setSwitchValue(ref.sw, Boolean(cfg[ref.key]), !masterEnabled, pendingKeys.has(ref.key));
      }

      // Diagnostics & Trust
      renderDiagnostics();
      ui.lblTrustSummary.textContent = c.trustTitle;
      for (let i = 0; i < trustItemNodes.length; i += 1) {
        const itemText = c.trustItems[i] || '';
        if (trustItemNodes[i].textContent !== itemText) trustItemNodes[i].textContent = itemText;
      }
    }

    async function savePatch(patch, { controlKey = '', optimistic = null, onSuccessMessage = '' } = {}) {
      if (!state) return false;
      const key = controlKey || 'global';
      if (pendingKeys.has(key)) return false;
      const prevConfig = Object.assign({}, state.config);
      settingsSeq += 1;
      pendingKeys.add(key);
      if (optimistic) {
        state.config = Object.assign({}, state.config, optimistic);
      }
      render({ force: true });

      try {
        const res = await fetch('/api/settings', {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(patch),
        });
        let data = null;
        try { data = await res.json(); } catch {}
        if (!res.ok) {
          const msg = (res.status === 401)
            ? copy().authError
            : (data && data.error) || ('HTTP ' + res.status);
          throw new Error(msg);
        }
        if (data && data.config) {
          state.config = data.config;
        }
        loadError = null;
        if (onSuccessMessage) showFeedback('ok', onSuccessMessage);
        return true;
      } catch (err) {
        state.config = prevConfig;
        showFeedback('error', copy().saveError(err?.message));
        return false;
      } finally {
        pendingKeys.delete(key);
        render({ force: true });
      }
    }

    async function runSessionAction(action, conversationId) {
      if (!state) return;
      const key = action === 'clear-inactive' ? 'sess:clear-inactive' : ('sess:' + conversationId);
      if (pendingKeys.has(key)) return;
      pendingKeys.add(key);
      render({ force: true });
      try {
        const body = action === 'clear-inactive' ? { action } : { action, conversationId };
        const res = await fetch('/api/persistent/session', {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(body),
        });
        let data = null;
        try { data = await res.json(); } catch {}
        if (!res.ok) {
          const msg = (res.status === 401)
            ? copy().authError
            : (data && data.error) || ('HTTP ' + res.status);
          throw new Error(msg);
        }
        if (data && data.persistentStats) {
          state.persistentStats = data.persistentStats;
        }
        const c = copy();
        const msg = action === 'clear-inactive'
          ? c.clearDone(Number(data?.affected || 0))
          : (c.sessionActionDone[action] || '');
        if (msg) showFeedback('ok', msg);
      } catch (err) {
        showFeedback('error', copy().sessionError(err?.message));
      } finally {
        pendingKeys.delete(key);
        render({ force: true });
      }
    }

    async function handleSync() {
      if (syncBusy) return;
      syncBusy = true;
      render({ force: true });
      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: headers(),
          body: '{}',
        });
        let data = null;
        try { data = await res.json(); } catch {}
        if (!res.ok) {
          const msg = (res.status === 401)
            ? copy().authError
            : (data && data.error) || ('HTTP ' + res.status);
          throw new Error(msg);
        }
        await poll({ force: true });
        const conn = Number(data?.bridge?.connectedCount ?? state?.bridge?.connectedCount ?? 0);
        showFeedback('ok', copy().syncOk(conn));
      } catch (err) {
        showFeedback('error', copy().syncError(err?.message));
      } finally {
        syncBusy = false;
        render({ force: true });
      }
    }

    function handleResetClick() {
      if (!state || pendingKeys.has('reset')) return;
      if (!resetConfirming) {
        resetConfirming = true;
        updateResetButton();
        resetTimer = setTimeout(() => {
          resetTimer = null;
          resetConfirming = false;
          updateResetButton();
        }, RESET_CONFIRM_MS);
        return;
      }
      cancelResetConfirm();
      savePatch({ reset: true }, { controlKey: 'reset', onSuccessMessage: copy().resetDone });
    }

    async function handleCopyStatus() {
      if (!state) return;
      const stats = state.persistentStats || {};
      const payload = {
        id: state.id,
        version: state.version,
        platform: state.platform,
        connectedWindows: Number(state.bridge?.connectedCount || 0),
        candidatePortCount: Number(state.bridge?.candidatePortCount || 0),
        persistentSummary: {
          enabled: Boolean(state.config?.enablePersistentMode),
          armed: Boolean(state.config?.persistentMode),
          strategy: state.config?.persistentStrategy || 'recursive',
          maxRounds: Number(state.config?.persistentMaxRounds || 0),
          activeSessions: Number(stats.activeSessions || 0),
          totalRounds: Number(stats.totalRounds || 0),
          pausedSessions: Number(stats.pausedSessions || 0),
          haltedSessions: Number(stats.haltedSessions || 0),
          cancelledSessions: Number(stats.cancelledSessions || 0),
          lastStopReason: stats.lastStopReason || null,
        },
        diagnostics: state.diagnostics || {},
      };
      const text = JSON.stringify(payload, null, 2);
      let ok = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch {}
      if (!ok) {
        let ta = null;
        try {
          ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          ta.style.pointerEvents = 'none';
          document.body.appendChild(ta);
          ta.select();
          ok = document.execCommand('copy');
        } catch {
          ok = false;
        } finally {
          if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
        }
      }
      if (copyTimer) clearTimeout(copyTimer);
      copyState = ok ? 'ok' : 'err';
      renderDiagnostics();
      copyTimer = setTimeout(() => {
        copyTimer = null;
        copyState = '';
        renderDiagnostics();
      }, 2200);
    }

    async function poll({ force = false } = {}) {
      if (disposed || pollInFlight) return;
      if (!force && document.hidden) return;
      pollInFlight = true;
      const pollSeq = settingsSeq;
      const ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
      activePollAbort = ctrl;
      try {
        const res = await fetch('/api/status', {
          headers: headers(),
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (disposed) return;
        if (!res.ok) {
          const isAuth = res.status === 401 || res.status === 403;
          loadError = isAuth ? 'auth' : 'http';
          lastRenderedSig = '';
          ui.statusPill.setAttribute('data-ok', '0');
          ui.statusText.textContent = copy().errorStatus;
          if (!state) {
            ui.loadingView.hidden = true;
            ui.loadingView.setAttribute('aria-busy', 'false');
          }
          showFeedback('error', isAuth ? copy().authError : (copy().networkError + ' (HTTP ' + res.status + ')'), {
            sticky: !state,
            showRetry: true,
          });
          return;
        }
        const next = await res.json();
        if (disposed) return;
        // Preserve in-flight or newer optimistic config if settings changed mid-poll
        if (state && pollSeq !== settingsSeq) {
          next.config = state.config;
        }
        const hadLoadError = Boolean(loadError);
        state = next;
        loadError = null;
        if (!ui.banner.hidden && ui.btnRetry.hidden === false) {
          showFeedback('', '');
        }
        render({ force: force || hadLoadError });
      } catch (err) {
        if (disposed || err?.name === 'AbortError') return;
        loadError = 'network';
        lastRenderedSig = '';
        ui.statusPill.setAttribute('data-ok', '0');
        ui.statusText.textContent = copy().errorStatus;
        if (!state) {
          ui.loadingView.hidden = true;
          ui.loadingView.setAttribute('aria-busy', 'false');
        }
        showFeedback('error', copy().networkError, { sticky: !state, showRetry: true });
      } finally {
        if (activePollAbort === ctrl) activePollAbort = null;
        pollInFlight = false;
      }
    }

    function startPolling() {
      stopPolling();
      if (disposed || document.hidden) return;
      pollTimer = setInterval(() => {
        if (!document.hidden) poll();
      }, POLL_MS);
    }

    function stopPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    function onVisibilityChange() {
      if (disposed) return;
      if (document.hidden) {
        stopPolling();
      } else {
        poll({ force: true });
        startPolling();
      }
    }

    function onColorSchemeChange() {
      syncDetectedTheme();
    }

    const mqDark = (typeof window.matchMedia === 'function')
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

    function onPageHide() {
      disposed = true;
      stopPolling();
      cancelResetConfirm();
      if (feedbackTimer) { clearTimeout(feedbackTimer); feedbackTimer = null; }
      if (copyTimer) { clearTimeout(copyTimer); copyTimer = null; }
      if (activePollAbort) {
        try { activePollAbort.abort(); } catch {}
        activePollAbort = null;
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mqDark) {
        try {
          if (mqDark.removeEventListener) mqDark.removeEventListener('change', onColorSchemeChange);
          else if (mqDark.removeListener) mqDark.removeListener(onColorSchemeChange);
        } catch {}
      }
      window.removeEventListener('pagehide', onPageHide);
    }

    initDom();
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (mqDark) {
      try {
        if (mqDark.addEventListener) mqDark.addEventListener('change', onColorSchemeChange);
        else if (mqDark.addListener) mqDark.addListener(onColorSchemeChange);
      } catch {}
    }
    window.addEventListener('pagehide', onPageHide);

    poll({ force: true });
    startPolling();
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
  const startedAtMs = Date.now();
  const effectiveToken = (typeof token === 'string' && token.trim()) ? token.trim() : randomBytes(32).toString('hex');
  const preloadJs = findPreloadJs(env);
  let boundPort = port;
  let cachedLogoSvg = null;
  let cachedLogoSig = '';

  function readLogoSvg() {
    try {
      const st = statSync(LOGO_SVG_PATH);
      const sig = `${st.size}:${st.mtimeMs}:${st.ctimeMs}:${st.ino}`;
      if (cachedLogoSvg !== null && sig === cachedLogoSig) return cachedLogoSvg;
      if (st.size > MAX_LOGO_BYTES) return null;
      cachedLogoSvg = readFileSync(LOGO_SVG_PATH, 'utf8');
      cachedLogoSig = sig;
      return cachedLogoSvg;
    } catch {
      return null;
    }
  }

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

      if (req.method === 'GET' && path === '/logo.svg') {
        const svg = readLogoSvg();
        if (!svg) return sendJson(res, 404, { error: 'Logo not found' });
        res.writeHead(200, baseSecurityHeaders({ 'content-type': 'image/svg+xml; charset=utf-8' }));
        res.end(svg);
        return;
      }

      if (req.method === 'GET' && path === '/favicon.ico') {
        res.writeHead(204, baseSecurityHeaders());
        res.end();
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
          'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'",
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
        const config = store ? store.getClientConfig() : {};
        const persistentStats = store ? store.getPersistentStats() : {
          activeSessions: 0,
          totalRounds: 0,
          lastRoundAt: null,
          cancelledSessions: 0,
          haltedSessions: 0,
          pausedSessions: 0,
          lastStopReason: null,
          sessions: [],
        };
        const bridgeStatus = bridge ? bridge.getStatus() : {};
        const storeDiag = store?.getDiagnostics ? store.getDiagnostics() : {};
        return sendJson(res, 200, {
          id: PLUGIN_ID,
          version: PLUGIN_VERSION,
          platform: process.platform,
          config,
          persistentStats,
          bridge: bridgeStatus,
          diagnostics: {
            nodeVersion: process.version,
            hasWebSocket: typeof globalThis.WebSocket === 'function',
            pid: process.pid,
            uptimeMs: Math.max(0, Date.now() - startedAtMs),
            bridgeConnected: Boolean(bridge && bridge.connectedCount() > 0),
            lastError: bridgeStatus.lastError || storeDiag.lastPersistError || storeDiag.lastSettingsError || storeDiag.lastSessionsError || null,
            watcherActive: Boolean(bridgeStatus.watcherActive),
            dataDir: store?.dataDir || null,
            settingsHealth: storeDiag.settingsHealth || 'unknown',
            sessionsHealth: storeDiag.sessionsHealth || 'unknown',
          },
        });
      }
      if (req.method === 'POST' && path === '/api/settings') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return sendJson(res, 400, { ok: false, error: 'Request body must be a JSON object' });
        }
        const config = store ? store.update(body, { throwOnPersistError: true }) : {};
        bridge?.broadcastConfig();
        return sendJson(res, 200, { ok: true, config });
      }
      if (req.method === 'POST' && path === '/api/persistent/session') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return sendJson(res, 400, { ok: false, error: 'Request body must be a JSON object' });
        }
        if (!store?.mutatePersistentSession) {
          return sendJson(res, 501, { ok: false, error: 'Session controls unavailable' });
        }
        const result = await store.mutatePersistentSession({
          action: body.action,
          conversationId: body.conversationId,
        });
        if (!result.ok) {
          return sendJson(res, result.statusCode || 400, { ok: false, error: result.error || 'Session action failed' });
        }
        return sendJson(res, 200, result);
      }
      if (req.method === 'POST' && path === '/api/sync') {
        const sync = bridge ? await bridge.syncAllWindows({ forceReinject: true }) : { ok: false };
        return sendJson(res, 200, { ok: true, sync, bridge: bridge?.getStatus?.() || {} });
      }
      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const code = err?.statusCode === 413 ? 413 : (err?.statusCode === 500 || err?.code === 'PERSIST_FAILED' ? 500 : 400);
      const extraHeaders = err?.closeConnection ? { connection: 'close' } : {};
      if (err?.closeConnection) {
        res.once('finish', () => {
          try { req.destroy(); } catch {}
        });
      }
      sendJson(res, code, { ok: false, error: err?.message || 'Bad request' }, extraHeaders);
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
        close: () => new Promise(done => {
          try { server.closeIdleConnections?.(); } catch {}
          const forceTimer = setTimeout(() => {
            try { server.closeAllConnections?.(); } catch {}
          }, 250);
          forceTimer.unref?.();
          server.close(() => {
            clearTimeout(forceTimer);
            done();
          });
        }),
      });
    });
  });
}
