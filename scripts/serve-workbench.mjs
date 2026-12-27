import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
let portRaw = process.env.PORT ?? '47123';
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--port' && i + 1 < args.length) {
    portRaw = args[i + 1];
    i += 1;
  } else if (arg.startsWith('--port=')) {
    portRaw = arg.slice('--port='.length);
  } else if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/serve-workbench.mjs [--port <1-65535>]');
    console.log('  Defaults to PORT env var or 47123, listening strictly on 127.0.0.1.');
    process.exit(0);
  } else {
    console.error(`Unknown option: ${arg}`);
    console.error('Usage: node scripts/serve-workbench.mjs [--port <1-65535>]');
    process.exit(1);
  }
}

const portStr = String(portRaw).trim();
if (!/^\d+$/.test(portStr)) {
  console.error(`Invalid PORT "${portRaw}": must be an integer between 1 and 65535.`);
  process.exit(1);
}
const port = Number(portStr);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid PORT "${portRaw}": must be an integer between 1 and 65535.`);
  process.exit(1);
}

const SECURITY_HEADERS = Object.freeze({
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
});

const ROUTES = new Map([
  ['/', { relPath: 'preview/workbench.html', contentType: 'text/html; charset=utf-8' }],
  ['/workbench.html', { relPath: 'preview/workbench.html', contentType: 'text/html; charset=utf-8' }],
  ['/src/codex-effort-slider.js', { relPath: 'src/codex-effort-slider.js', contentType: 'application/javascript; charset=utf-8' }],
  ['/assets/logo.svg', { relPath: 'assets/logo.svg', contentType: 'image/svg+xml' }],
]);

function isAllowedHost(hostHeader, expectedPort) {
  const host = String(hostHeader || '').trim().toLowerCase();
  const match = /^(127\.0\.0\.1|localhost|\[::1\]):(\d+)$/.exec(host);
  if (!match) return false;
  return Number(match[2]) === expectedPort;
}

function sendPlain(res, status, message, extraHeaders = {}, isHead = false) {
  if (res.writableEnded) return;
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'text/plain; charset=utf-8',
    ...extraHeaders,
  });
  res.end(isHead ? undefined : message);
}

const server = createServer((req, res) => {
  const isHead = req.method === 'HEAD';
  if (req.method !== 'GET' && !isHead) {
    sendPlain(res, 405, 'Method not allowed', { allow: 'GET, HEAD' });
    return;
  }

  const boundPort = server.address()?.port || port;
  if (!isAllowedHost(req.headers.host, boundPort)) {
    sendPlain(res, 403, 'Forbidden host', {}, isHead);
    return;
  }

  let url;
  try {
    url = new URL(req.url || '/', `http://127.0.0.1:${boundPort}`);
  } catch {
    sendPlain(res, 400, 'Bad request URL', {}, isHead);
    return;
  }

  if (url.pathname === '/favicon.ico') {
    res.writeHead(204, SECURITY_HEADERS);
    res.end();
    return;
  }

  const route = ROUTES.get(url.pathname);
  if (!route) {
    sendPlain(res, 404, 'Not found', {}, isHead);
    return;
  }

  try {
    const body = readFileSync(join(rootDir, route.relPath));
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': route.contentType,
      'content-length': body.byteLength,
    });
    res.end(isHead ? undefined : body);
  } catch (err) {
    if (err?.code === 'ENOENT') {
      sendPlain(res, 404, 'Asset missing', {}, isHead);
      return;
    }
    sendPlain(res, 500, 'Internal error', {}, isHead);
  }
});

server.on('error', err => {
  if (err?.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use on 127.0.0.1. Retry with PORT=<other> or --port <other>.`);
  } else {
    console.error(`Workbench server failed: ${err?.message || err}`);
  }
  process.exit(1);
});

server.listen(port, '127.0.0.1', () => {
  const addr = server.address();
  console.log(`WORKBENCH_URL=http://127.0.0.1:${addr.port}/`);
  console.log('Serving local Codex Effort Slider workbench on loopback only. Press Ctrl+C to stop.');
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  server.closeIdleConnections?.();
  server.closeAllConnections?.();
  const timer = setTimeout(() => process.exit(0), 1500);
  timer.unref?.();
  server.close(() => {
    clearTimeout(timer);
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
