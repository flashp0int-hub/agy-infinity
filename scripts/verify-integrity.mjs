import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, PLUGIN_VERSION } from '../lib/store.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const JSON_FILES = [
  'plugin.json',
  'package.json',
  'hooks.json',
  'sidecars/codex-slider/sidecar.json',
  'locale/en.json',
  'locale/zh.json',
];

const REQUIRED_FILES = [
  'LICENSE',
  'README.md',
  'assets/logo.svg',
  'icon.svg',
  'cordis.patch.yml',
  'docs/DETAIL.md',
  'docs/DETAIL.zh.md',
  'hooks.json',
  'preview/workbench.html',
];

const DOC_BOM_FILES = [
  'README.md',
  'LICENSE',
  'assets/logo.svg',
  'icon.svg',
  'cordis.patch.yml',
  'docs/DETAIL.md',
  'docs/DETAIL.zh.md',
  'preview/workbench.html',
];

const RUNTIME_CODE_FILES = [
  'index.js',
  'client.js',
  'src/codex-effort-slider.js',
  'sidecars/codex-slider/payload.js',
  'lib/store.mjs',
  'lib/dsh-persistent.mjs',
  'lib/cdp-bridge.mjs',
  'lib/web-ui.mjs',
  'sidecars/codex-slider/main.mjs',
  'scripts/persistent-hook.mjs',
  'scripts/install.mjs',
  'scripts/uninstall.mjs',
  'scripts/serve-workbench.mjs',
  'scripts/sync-bundle.mjs',
  'scripts/doctor.mjs',
];

// Host-anchored allowlist: blocks localhost.evil.com, 127.0.0.1.attacker, 127.0.0.1@evil, and w3.org path tricks
// while permitting loopback template URLs like http://127.0.0.1:${port}/path.
const EXTERNAL_HTTP_URL_RE = /https?:\/\/(?!(?:127\.0\.0\.1|localhost|\[::1\])(?::(?:\d+|\$\{[^}\r\n]+\}))?(?:[/?#'"`\s)\]},;]|$)|www\.w3\.org\/2000\/svg(?:['"`\s)]|$))/i;

const FORBIDDEN_CODE_PATTERNS = [
  { name: 'innerHTML assignment/access', re: /(?:\.\s*innerHTML\b|\[\s*['"`]innerHTML['"`]\s*\])/ },
  { name: 'outerHTML assignment/access', re: /(?:\.\s*outerHTML\b|\[\s*['"`]outerHTML['"`]\s*\])/ },
  { name: 'insertAdjacentHTML call', re: /\.\s*insertAdjacentHTML\s*\(/ },
  { name: 'document.write/writeln call', re: /\bdocument\s*\.\s*write(?:ln)?\s*\(/ },
  { name: 'DOMParser usage', re: /\bnew\s+DOMParser\s*\(/ },
  { name: 'createContextualFragment call', re: /\.\s*createContextualFragment\s*\(/ },
  { name: 'iframe srcdoc assignment', re: /(?:\.\s*srcdoc\b|\[\s*['"`]srcdoc['"`]\s*\])/ },
  { name: 'string-argument setTimeout/setInterval', re: /\bset(?:Timeout|Interval)\s*\(\s*['"`]/ },
  { name: 'eval call', re: /\beval\s*\(/ },
  { name: 'new Function call', re: /\bnew\s+Function\s*\(/ },
  { name: 'refresh_token access', re: /\brefresh[_-]?token\b/i },
  { name: 'OS credential store access', re: /\b(keytar|cmdkey|credman|security\s+find-generic-password)\b/i },
  { name: 'external http(s) URL', re: EXTERNAL_HTTP_URL_RE },
  { name: 'app.asar file operation', re: /(?:readFile|writeFile|open|copyFile|rename|unlink|rm|cp|exists|spawn|exec|join|resolve)\w*\s*\([^)]*app\.asar/i },
];

const FORBIDDEN_HTML_PATTERNS = [
  { name: 'innerHTML assignment/access', re: /(?:\.\s*innerHTML\b|\[\s*['"`]innerHTML['"`]\s*\])/ },
  { name: 'outerHTML assignment/access', re: /(?:\.\s*outerHTML\b|\[\s*['"`]outerHTML['"`]\s*\])/ },
  { name: 'insertAdjacentHTML call', re: /\.\s*insertAdjacentHTML\s*\(/ },
  { name: 'document.write/writeln call', re: /\bdocument\s*\.\s*write(?:ln)?\s*\(/ },
  { name: 'eval call', re: /\beval\s*\(/ },
  { name: 'new Function call', re: /\bnew\s+Function\s*\(/ },
  { name: 'external http(s) URL', re: EXTERNAL_HTTP_URL_RE },
  { name: 'protocol-relative URL', re: /(?:src|href)\s*=\s*['"]\/\//i },
];

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return', 'throw', 'case', 'delete', 'void', 'typeof', 'yield', 'await',
  'in', 'instanceof', 'new', 'of', 'else', 'do',
]);

/**
 * State-machine JS comment stripper that preserves string literals, template
 * literals (including nested ${...} expressions), and regex literals so
 * comment-like sequences inside quotes cannot hide executable code.
 */
function stripJsComments(src) {
  let out = '';
  let i = 0;
  const len = src.length;
  let state = 'code';
  let canStartRegex = true;
  let lastWord = '';
  let regexInCharClass = false;
  const templateBraceStack = [];

  const isIdentStart = ch => /[A-Za-z_$]/.test(ch);
  const isIdentPart = ch => /[A-Za-z0-9_$]/.test(ch);

  while (i < len) {
    const ch = src[i];
    const next = i + 1 < len ? src[i + 1] : '';

    if (state === 'line_comment') {
      if (ch === '\n' || ch === '\r') {
        out += ch;
        state = 'code';
      }
      i += 1;
      continue;
    }

    if (state === 'block_comment') {
      if (ch === '*' && next === '/') {
        state = 'code';
        out += ' ';
        i += 2;
      } else {
        if (ch === '\n' || ch === '\r') out += ch;
        i += 1;
      }
      continue;
    }

    if (state === 'single_quote' || state === 'double_quote') {
      const quote = state === 'single_quote' ? '\'' : '"';
      out += ch;
      if (ch === '\\' && next) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) {
        state = 'code';
        canStartRegex = false;
        lastWord = '';
      }
      i += 1;
      continue;
    }

    if (state === 'template') {
      if (ch === '\\' && next) {
        out += ch + next;
        i += 2;
        continue;
      }
      if (ch === '`') {
        out += ch;
        state = 'code';
        canStartRegex = false;
        lastWord = '';
        i += 1;
        continue;
      }
      if (ch === '$' && next === '{') {
        out += '${';
        templateBraceStack.push(0);
        state = 'code';
        canStartRegex = true;
        lastWord = '';
        i += 2;
        continue;
      }
      out += ch;
      i += 1;
      continue;
    }

    if (state === 'regex') {
      out += ch;
      if (ch === '\\' && next) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === '[') {
        regexInCharClass = true;
      } else if (ch === ']') {
        regexInCharClass = false;
      } else if (ch === '/' && !regexInCharClass) {
        state = 'code';
        canStartRegex = false;
        lastWord = '';
      }
      i += 1;
      continue;
    }

    // state === 'code'
    if (ch === '/' && next === '/') {
      state = 'line_comment';
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      state = 'block_comment';
      i += 2;
      continue;
    }
    if (ch === '\'') {
      out += ch;
      state = 'single_quote';
      i += 1;
      continue;
    }
    if (ch === '"') {
      out += ch;
      state = 'double_quote';
      i += 1;
      continue;
    }
    if (ch === '`') {
      out += ch;
      state = 'template';
      i += 1;
      continue;
    }
    if (ch === '/' && canStartRegex) {
      out += ch;
      state = 'regex';
      regexInCharClass = false;
      i += 1;
      continue;
    }

    if (ch === '{' && templateBraceStack.length > 0) {
      templateBraceStack[templateBraceStack.length - 1] += 1;
      out += ch;
      canStartRegex = true;
      lastWord = '';
      i += 1;
      continue;
    }
    if (ch === '}' && templateBraceStack.length > 0) {
      if (templateBraceStack[templateBraceStack.length - 1] === 0) {
        templateBraceStack.pop();
        out += ch;
        state = 'template';
        i += 1;
        continue;
      }
      templateBraceStack[templateBraceStack.length - 1] -= 1;
      out += ch;
      canStartRegex = true;
      lastWord = '';
      i += 1;
      continue;
    }

    if (isIdentStart(ch)) {
      let word = ch;
      i += 1;
      while (i < len && isIdentPart(src[i])) {
        word += src[i];
        i += 1;
      }
      out += word;
      lastWord = word;
      canStartRegex = REGEX_PRECEDING_KEYWORDS.has(word);
      continue;
    }

    out += ch;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      canStartRegex = false;
      lastWord = '';
    } else if (ch === ')' || ch === ']') {
      canStartRegex = false;
      lastWord = '';
    } else if (ch === '+' && next === '+' || ch === '-' && next === '-') {
      out += next;
      canStartRegex = false;
      lastWord = '';
      i += 2;
      continue;
    } else if ('([{,;:?=!&|^~+-*%<>'.includes(ch)) {
      canStartRegex = true;
      lastWord = '';
    } else {
      canStartRegex = Boolean(lastWord && REGEX_PRECEDING_KEYWORDS.has(lastWord));
    }
    i += 1;
  }

  return out;
}

function hasUtf8Bom(buf) {
  return buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
}

function isInsideDir(baseDir, candidatePath) {
  const rel = relative(baseDir, candidatePath);
  return Boolean(rel) && !rel.startsWith('..') && !isAbsolute(rel);
}

let failed = false;
function fail(msg) {
  console.error('FAIL:', msg);
  failed = true;
}

for (const rel of REQUIRED_FILES) {
  if (!existsSync(join(rootDir, rel))) fail(`Missing required file: ${rel}`);
}

const checkBomFiles = [...DOC_BOM_FILES, ...(existsSync(join(rootDir, 'CHANGELOG.md')) ? ['CHANGELOG.md'] : [])];
for (const rel of checkBomFiles) {
  const full = join(rootDir, rel);
  if (!existsSync(full)) continue;
  if (hasUtf8Bom(readFileSync(full))) fail(`UTF-8 BOM detected in ${rel}`);
}

for (const rel of JSON_FILES) {
  const full = join(rootDir, rel);
  if (!existsSync(full)) { fail(`Missing ${rel}`); continue; }
  const buf = readFileSync(full);
  if (hasUtf8Bom(buf)) fail(`UTF-8 BOM detected in ${rel}`);
  try {
    JSON.parse(buf.toString('utf8'));
  } catch (err) {
    fail(`Invalid JSON in ${rel}: ${err.message}`);
  }
}

let payHash = '';
const srcFull = join(rootDir, 'src/codex-effort-slider.js');
const payFull = join(rootDir, 'sidecars/codex-slider/payload.js');
if (!existsSync(srcFull)) {
  fail('Missing src/codex-effort-slider.js');
} else if (!existsSync(payFull)) {
  fail('Missing sidecars/codex-slider/payload.js (run npm run sync)');
} else {
  const srcHash = createHash('sha256').update(readFileSync(srcFull)).digest('hex');
  payHash = createHash('sha256').update(readFileSync(payFull)).digest('hex');
  if (srcHash !== payHash) {
    fail('payload.js out of sync with src/codex-effort-slider.js (run npm run sync)');
  }
}

for (const rel of RUNTIME_CODE_FILES) {
  const full = join(rootDir, rel);
  if (!existsSync(full)) { fail(`Missing ${rel}`); continue; }
  const buf = readFileSync(full);
  if (hasUtf8Bom(buf)) fail(`UTF-8 BOM detected in ${rel}`);
  const code = stripJsComments(buf.toString('utf8'));
  for (const rule of FORBIDDEN_CODE_PATTERNS) {
    if (rule.re.test(code)) {
      fail(`Security rule violated (${rule.name}) in ${rel}`);
    }
  }
}

// Validate preview/workbench.html for external CDN/network refs and unsafe sinks
const workbenchFull = join(rootDir, 'preview/workbench.html');
if (existsSync(workbenchFull)) {
  const html = readFileSync(workbenchFull, 'utf8');
  const htmlWithoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const rule of FORBIDDEN_HTML_PATTERNS) {
    if (rule.re.test(htmlWithoutComments)) {
      fail(`Workbench rule violated (${rule.name}) in preview/workbench.html`);
    }
  }
  const scriptSrcRe = /<script\b[^>]*\bsrc\s*=\s*['"]([^'"]+)['"]/gi;
  let match;
  while ((match = scriptSrcRe.exec(htmlWithoutComments)) !== null) {
    const src = match[1];
    if (!/^\/src\/codex-effort-slider\.js$/.test(src)) {
      fail(`Unexpected <script src="${src}"> in preview/workbench.html`);
    }
  }
}

// Validate SVG safety across Antigravity logo and DSH icon
for (const svgRel of ['assets/logo.svg', 'icon.svg']) {
  const svgFull = join(rootDir, svgRel);
  if (!existsSync(svgFull)) continue;
  const svg = readFileSync(svgFull, 'utf8');
  if (!/^\s*(?:<\?xml[^>]*>\s*)?<svg\b/i.test(svg) || !/<\/svg>\s*$/i.test(svg)) {
    fail(`${svgRel} is not a well-formed standalone <svg> document`);
  }
  if (/<script\b/i.test(svg)) fail(`${svgRel} must not contain <script>`);
  if (/<foreignObject\b/i.test(svg)) fail(`${svgRel} must not contain <foreignObject>`);
  if (/\son[a-z]+\s*=/i.test(svg)) fail(`${svgRel} must not contain inline event handlers`);
  if (/(?:xlink:)?href\s*=\s*['"](?!#)/i.test(svg)) fail(`${svgRel} must not contain external href references`);
  if (/url\s*\(\s*['"]?(?!#)/i.test(svg)) fail(`${svgRel} must not contain external url() references`);
  if (EXTERNAL_HTTP_URL_RE.test(svg)) fail(`${svgRel} contains disallowed external http(s) URL`);
}

// Validate DSH bundle manifest exports and cordis patch
const patchFull = join(rootDir, 'cordis.patch.yml');
if (existsSync(patchFull)) {
  const patch = readFileSync(patchFull, 'utf8');
  if (!patch.includes(`name: '${PLUGIN_ID}'`) && !patch.includes(`name: "${PLUGIN_ID}"`)) {
    fail(`cordis.patch.yml must reference plugin ID ${PLUGIN_ID}`);
  }
}

// Manifest & cross-file consistency checks
const loadJsonOrNull = rel => {
  try { return JSON.parse(readFileSync(join(rootDir, rel), 'utf8')); } catch { return null; }
};
const manifest = loadJsonOrNull('plugin.json');
const pkg = loadJsonOrNull('package.json');
const hooks = loadJsonOrNull('hooks.json');
const sidecar = loadJsonOrNull('sidecars/codex-slider/sidecar.json');

if (manifest && pkg) {
  if (!/^agy-powertools-mods-[a-z0-9][a-z0-9-]{0,47}$/.test(manifest.name || '')) {
    fail(`plugin.json name does not match companion convention: ${manifest.name}`);
  }
  if (manifest.name !== pkg.name || manifest.name !== PLUGIN_ID) {
    fail(`Plugin ID mismatch: plugin.json=${manifest.name}, package.json=${pkg.name}, store=${PLUGIN_ID}`);
  }
  if (manifest.version !== pkg.version || manifest.version !== PLUGIN_VERSION) {
    fail(`Version mismatch: plugin.json=${manifest.version}, package.json=${pkg.version}, store=${PLUGIN_VERSION}`);
  }
  if (typeof manifest.displayName !== 'string' || !manifest.displayName.trim()) {
    fail('plugin.json missing non-empty displayName');
  }
  if (typeof manifest.description !== 'string' || !manifest.description.trim()) {
    fail('plugin.json missing non-empty description');
  }
  if (manifest.license !== pkg.license) {
    fail(`License mismatch: plugin.json=${manifest.license}, package.json=${pkg.license}`);
  }
  const logoResolved = manifest.logo ? resolve(rootDir, manifest.logo) : '';
  if (!manifest.logo || !isInsideDir(rootDir, logoResolved) || !existsSync(logoResolved)) {
    fail(`plugin.json logo missing, unreadable, or outside repo: ${manifest.logo}`);
  }
}

if (sidecar) {
  const sidecarDir = join(rootDir, 'sidecars/codex-slider');
  if (sidecar.command !== 'node') fail(`sidecar.json command must be "node", got: ${sidecar.command}`);
  if (!Array.isArray(sidecar.args) || sidecar.args.length === 0 || typeof sidecar.args[0] !== 'string') {
    fail('sidecar.json args must be a non-empty array starting with script path');
  } else {
    const entry = resolve(sidecarDir, sidecar.args[0]);
    if (!isInsideDir(sidecarDir, entry) || !existsSync(entry)) {
      fail(`sidecar.json entry missing or escapes sidecar directory: ${sidecar.args[0]}`);
    }
  }
  if (sidecar.has_web_ui !== true) fail('sidecar.json has_web_ui must be true');
  if (sidecar.agent_permissions?.allows_user_interactions !== false) {
    fail('sidecar.json agent_permissions.allows_user_interactions must be false');
  }
  const views = sidecar.ui_config?.views;
  if (!Array.isArray(views) || views.length === 0 || !views.some(v => v && v.path === '/' && typeof v.entrypoint === 'string' && v.entrypoint.trim())) {
    fail('sidecar.json ui_config.views must declare a valid "/" entrypoint');
  }
}

if (hooks) {
  const persistentGroup = hooks['codex-persistent-mode'];
  if (!persistentGroup || !Array.isArray(persistentGroup.PreInvocation) || !Array.isArray(persistentGroup.Stop)) {
    fail('hooks.json missing codex-persistent-mode PreInvocation/Stop flat handler arrays');
  } else {
    if (typeof persistentGroup.enabled !== 'boolean') {
      fail('hooks.json codex-persistent-mode.enabled must be a boolean');
    }
    for (const phase of ['PreInvocation', 'Stop']) {
      const list = persistentGroup[phase];
      if (list.length === 0) fail(`hooks.json codex-persistent-mode.${phase} must be non-empty`);
      for (const h of list) {
        if (!h || h.type !== 'command' || typeof h.command !== 'string') {
          fail(`hooks.json codex-persistent-mode.${phase} has invalid command handler`);
          continue;
        }
        if (h.timeout !== undefined && (!Number.isInteger(h.timeout) || h.timeout < 1 || h.timeout > 120)) {
          fail(`hooks.json codex-persistent-mode.${phase} timeout must be an integer 1..120, got: ${h.timeout}`);
        }
        const m = /^node\s+(?:\.\/)?([^\s'"]+)$/.exec(h.command.trim());
        if (!m) {
          fail(`hooks.json codex-persistent-mode.${phase} command must match "node ./<path>": ${h.command}`);
          continue;
        }
        const target = resolve(rootDir, m[1]);
        if (!isInsideDir(rootDir, target) || !existsSync(target)) {
          fail(`hooks.json codex-persistent-mode.${phase} command target missing or escapes repo: ${h.command}`);
        }
      }
    }
  }
}

// Guard against stale README plugin_data path regression
const readmeFull = join(rootDir, 'README.md');
if (existsSync(readmeFull)) {
  const readme = readFileSync(readmeFull, 'utf8');
  if (readme.includes('plugin_data/agy-infinity')) {
    fail('README.md references stale plugin_data/agy-infinity path (actual PLUGIN_ID is agy-powertools-mods-codex-effort-slider)');
  }
}

// Syntax validation via `node --check` across all JS/MJS files (including scripts not imported by tests)
const syntaxTargets = new Set([...RUNTIME_CODE_FILES, 'scripts/verify-integrity.mjs']);
const testsDir = join(rootDir, 'tests');
if (existsSync(testsDir)) {
  for (const name of readdirSync(testsDir)) {
    if (/\.(?:m?js)$/.test(name)) syntaxTargets.add(`tests/${name}`);
  }
}
for (const rel of syntaxTargets) {
  const full = join(rootDir, rel);
  if (!existsSync(full)) continue;
  const res = spawnSync(process.execPath, ['--check', full], { encoding: 'utf8' });
  if (res.status !== 0) {
    fail(`Syntax check failed in ${rel}: ${(res.stderr || res.stdout || '').trim()}`);
  }
}

// Node / WebSocket runtime warning (non-fatal unless <20)
const nodeMajor = Number(process.versions.node.split('.')[0] || 0);
if (nodeMajor < 20) {
  fail(`Node ${process.versions.node} is unsupported; require >=22.0.0`);
} else if (nodeMajor < 22 || typeof globalThis.WebSocket !== 'function') {
  console.warn(`WARN: Node ${process.versions.node} lacks unflagged globalThis.WebSocket; sidecar CDP bridge requires Node >=22.0.0.`);
}

if (failed) process.exit(1);
console.log(`Integrity & Security Audit PASSED (v${PLUGIN_VERSION}, payload sha256:${payHash.slice(0, 16)}, syntax checked ${syntaxTargets.size} files)`);
