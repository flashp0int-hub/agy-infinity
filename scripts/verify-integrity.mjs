import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_VERSION } from '../lib/store.mjs';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');

const JSON_FILES = [
  'plugin.json',
  'package.json',
  'hooks.json',
  'sidecars/codex-slider/sidecar.json',
];

const REQUIRED_FILES = [
  'LICENSE',
  'README.md',
  'assets/logo.svg',
  'hooks.json',
];

const RUNTIME_CODE_FILES = [
  'src/codex-effort-slider.js',
  'sidecars/codex-slider/payload.js',
  'lib/store.mjs',
  'lib/cdp-bridge.mjs',
  'lib/web-ui.mjs',
  'sidecars/codex-slider/main.mjs',
  'scripts/persistent-hook.mjs',
  'scripts/install.mjs',
  'scripts/uninstall.mjs',
];

const FORBIDDEN_CODE_PATTERNS = [
  { name: 'innerHTML assignment/access', re: /\.\s*innerHTML\b/ },
  { name: 'outerHTML assignment/access', re: /\.\s*outerHTML\b/ },
  { name: 'insertAdjacentHTML call', re: /\.\s*insertAdjacentHTML\s*\(/ },
  { name: 'document.write/writeln call', re: /\bdocument\s*\.\s*write(?:ln)?\s*\(/ },
  { name: 'DOMParser usage', re: /\bnew\s+DOMParser\s*\(/ },
  { name: 'createContextualFragment call', re: /\.\s*createContextualFragment\s*\(/ },
  { name: 'iframe srcdoc assignment', re: /\.\s*srcdoc\b/ },
  { name: 'string-argument setTimeout/setInterval', re: /\bset(?:Timeout|Interval)\s*\(\s*['"`]/ },
  { name: 'eval call', re: /\beval\s*\(/ },
  { name: 'new Function call', re: /\bnew\s+Function\s*\(/ },
  { name: 'refresh_token access', re: /\brefresh[_-]?token\b/i },
  { name: 'OS credential store access', re: /\b(keytar|cmdkey|credman|security\s+find-generic-password)\b/i },
  { name: 'external http(s) URL', re: /https?:\/\/(?!127\.0\.0\.1|localhost|\[::1\]|www\.w3\.org\/2000\/svg)/i },
  { name: 'app.asar file operation', re: /(?:readFile|writeFile|open|copyFile|rename|unlink|rm|cp|exists)\w*\s*\([^)]*app\.asar/i },
];

let failed = false;
function fail(msg) {
  console.error('FAIL:', msg);
  failed = true;
}

for (const rel of REQUIRED_FILES) {
  if (!existsSync(join(rootDir, rel))) fail(`Missing required file: ${rel}`);
}

for (const rel of JSON_FILES) {
  const full = join(rootDir, rel);
  if (!existsSync(full)) { fail(`Missing ${rel}`); continue; }
  const buf = readFileSync(full);
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    fail(`UTF-8 BOM detected in ${rel}`);
  }
  try { JSON.parse(buf.toString('utf8')); } catch (err) {
    fail(`Invalid JSON in ${rel}: ${err.message}`);
  }
}

const srcBuf = readFileSync(join(rootDir, 'src/codex-effort-slider.js'));
const payBuf = readFileSync(join(rootDir, 'sidecars/codex-slider/payload.js'));
const srcHash = createHash('sha256').update(srcBuf).digest('hex');
const payHash = createHash('sha256').update(payBuf).digest('hex');
if (srcHash !== payHash) {
  fail('payload.js out of sync with src/codex-effort-slider.js (run npm run sync)');
}

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

for (const rel of RUNTIME_CODE_FILES) {
  const full = join(rootDir, rel);
  if (!existsSync(full)) { fail(`Missing ${rel}`); continue; }
  const buf = readFileSync(full);
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    fail(`UTF-8 BOM detected in ${rel}`);
  }
  const code = stripComments(buf.toString('utf8'));
  for (const rule of FORBIDDEN_CODE_PATTERNS) {
    if (rule.re.test(code)) {
      fail(`Security rule violated (${rule.name}) in ${rel}`);
    }
  }
}

const manifest = JSON.parse(readFileSync(join(rootDir, 'plugin.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
const hooks = JSON.parse(readFileSync(join(rootDir, 'hooks.json'), 'utf8'));

if (!/^agy-powertools-mods-[a-z0-9][a-z0-9-]{0,47}$/.test(manifest.name || '')) {
  fail(`plugin.json name does not match companion convention: ${manifest.name}`);
}
if (manifest.version !== pkg.version || manifest.version !== PLUGIN_VERSION) {
  fail(`Version mismatch: plugin.json=${manifest.version}, package.json=${pkg.version}, store=${PLUGIN_VERSION}`);
}
if (!manifest.logo || !existsSync(join(rootDir, manifest.logo))) {
  fail(`plugin.json logo missing or unreadable: ${manifest.logo}`);
}
const persistentGroup = hooks['codex-persistent-mode'];
if (!persistentGroup || !Array.isArray(persistentGroup.PreInvocation) || !Array.isArray(persistentGroup.Stop)) {
  fail('hooks.json missing codex-persistent-mode PreInvocation/Stop flat handler arrays');
} else {
  for (const phase of ['PreInvocation', 'Stop']) {
    const list = persistentGroup[phase];
    if (list.length === 0) fail(`hooks.json codex-persistent-mode.${phase} must be non-empty`);
    for (const h of list) {
      if (!h || h.type !== 'command' || typeof h.command !== 'string') {
        fail(`hooks.json codex-persistent-mode.${phase} has invalid command handler`);
        continue;
      }
      const m = /^node\s+(?:\.\/)?([^\s'"]+)$/.exec(h.command.trim());
      if (!m || !existsSync(join(rootDir, m[1]))) {
        fail(`hooks.json codex-persistent-mode.${phase} command target missing: ${h.command}`);
      }
    }
  }
}

if (failed) process.exit(1);
console.log(`Integrity & Security Audit PASSED (v${PLUGIN_VERSION}, payload sha256:${payHash.slice(0, 16)})`);
