import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, PLUGIN_VERSION } from '../lib/store.mjs';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const targetBase = process.env.AGY_PLUGINS_DIR || join(homedir(), '.gemini', 'config', 'plugins');
const targetDir = join(targetBase, PLUGIN_ID);

// Ensure payload.js is bit-identical to src/codex-effort-slider.js before installing
const srcHash = createHash('sha256').update(readFileSync(join(rootDir, 'src', 'codex-effort-slider.js'))).digest('hex');
const payHash = createHash('sha256').update(readFileSync(join(rootDir, 'sidecars', 'codex-slider', 'payload.js'))).digest('hex');
if (srcHash !== payHash) {
  console.error('Refusing to install: sidecars/codex-slider/payload.js is out of sync with src/codex-effort-slider.js. Run `npm run sync` first.');
  process.exit(1);
}

const INCLUDE = [
  'plugin.json',
  'package.json',
  'hooks.json',
  'LICENSE',
  'README.md',
  'assets',
  'lib',
  'sidecars',
];

const RUNTIME_SCRIPTS = [
  'scripts/persistent-hook.mjs',
];

const EXECUTABLE_REL_PATHS = new Set([
  'scripts/persistent-hook.mjs',
  'sidecars/codex-slider/main.mjs',
]);

function sleepSyncMs(ms) {
  if (ms <= 0) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) { /* fallback */ }
  }
}

function atomicCopyFile(srcPath, destPath) {
  mkdirSync(dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(tmpPath, readFileSync(srcPath));
  const relPosix = relative(rootDir, srcPath).replace(/\\/g, '/');
  if (process.platform !== 'win32' && EXECUTABLE_REL_PATHS.has(relPosix)) {
    try { chmodSync(tmpPath, 0o755); } catch {}
  }
  try {
    let lastErr = null;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        renameSync(tmpPath, destPath);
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

function syncEntryInPlace(srcPath, destPath) {
  if (statSync(srcPath).isDirectory()) {
    mkdirSync(destPath, { recursive: true });
    const srcEntries = new Set(readdirSync(srcPath));
    for (const name of srcEntries) {
      syncEntryInPlace(join(srcPath, name), join(destPath, name));
    }
    for (const existing of readdirSync(destPath)) {
      if (!srcEntries.has(existing)) {
        rmSync(join(destPath, existing), { recursive: true, force: true });
      }
    }
  } else {
    atomicCopyFile(srcPath, destPath);
  }
}

try {
  mkdirSync(targetDir, { recursive: true });
  for (const entry of INCLUDE) {
    const src = join(rootDir, entry);
    if (!existsSync(src)) continue;
    syncEntryInPlace(src, join(targetDir, entry));
  }

  const destScriptsDir = join(targetDir, 'scripts');
  mkdirSync(destScriptsDir, { recursive: true });
  const allowedScripts = new Set(RUNTIME_SCRIPTS.map(rel => basename(rel)));
  for (const rel of RUNTIME_SCRIPTS) {
    const src = join(rootDir, rel);
    if (existsSync(src)) atomicCopyFile(src, join(targetDir, rel));
  }
  for (const existing of readdirSync(destScriptsDir)) {
    if (!allowedScripts.has(existing)) {
      rmSync(join(destScriptsDir, existing), { recursive: true, force: true });
    }
  }
} catch (err) {
  if (err?.code === 'EBUSY' || err?.code === 'EPERM' || err?.code === 'EACCES') {
    console.error(`Could not install ${PLUGIN_ID} into ${targetDir} because a file is currently locked by a running Antigravity sidecar. Disable the plugin in Antigravity (Plugins -> Installed) or close Antigravity, then re-run install.`);
    process.exit(1);
  }
  throw err;
}

console.log(`Installed ${PLUGIN_ID} v${PLUGIN_VERSION} side-by-side into: ${targetDir}`);
console.log('Zero modifications made to app.asar, agy-powertools, or config.json.');
