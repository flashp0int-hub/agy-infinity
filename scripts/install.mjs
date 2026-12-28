import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, PLUGIN_VERSION, resolvePluginDataDir } from '../lib/store.mjs';

const REPO_NAME = 'agy-infinity';
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
let dryRun = false;
let statusMode = false;
for (const arg of args) {
  if (arg === '--dry-run') {
    dryRun = true;
  } else if (arg === '--status') {
    statusMode = true;
  } else if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/install.mjs [--dry-run] [--status]');
    console.log('  (default)   Atomically install/update plugin into AGY_PLUGINS_DIR or ~/.gemini/config/plugins/');
    console.log('  --dry-run   Show planned file changes without modifying the filesystem');
    console.log('  --status    Inspect installed plugin version, sync hash, and runtime files');
    process.exit(0);
  } else {
    console.error(`Unknown option: ${arg}`);
    console.error('Usage: node scripts/install.mjs [--dry-run] [--status]');
    process.exit(1);
  }
}

if (dryRun && statusMode) {
  console.error('Cannot combine --dry-run and --status.');
  process.exit(1);
}

const rawPluginsDir = process.env.AGY_PLUGINS_DIR;
if (rawPluginsDir !== undefined && !rawPluginsDir.trim()) {
  console.error('AGY_PLUGINS_DIR is set but empty/whitespace. Unset it or provide a valid directory path.');
  process.exit(1);
}
const targetBase = resolve(rawPluginsDir?.trim() || join(homedir(), '.gemini', 'config', 'plugins'));
const targetDir = resolve(targetBase, PLUGIN_ID);
if (dirname(targetDir) !== targetBase || basename(targetDir) !== PLUGIN_ID) {
  console.error(`Unsafe plugin install path resolved: ${targetDir}`);
  process.exit(1);
}

const INCLUDE_FILES = [
  'LICENSE',
  'README.md',
  'package.json',
];

const INCLUDE_DIRS = [
  'assets',
  'lib',
  'sidecars',
];

const RUNTIME_SCRIPTS = [
  'scripts/persistent-hook.mjs',
];

// Manifests written LAST so referenced libs/sidecars/hooks are already in place.
const FINAL_MANIFESTS = [
  'hooks.json',
  'plugin.json',
];

const EXECUTABLE_REL_PATHS = new Set([
  'scripts/persistent-hook.mjs',
  'sidecars/codex-slider/main.mjs',
]);

const JUNK_FILE_NAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  'Desktop.ini',
]);

const STALE_TMP_RE = /\.\d+(?:\.[0-9a-f]+)?\.tmp$/i;

function isJunkName(name) {
  return JUNK_FILE_NAMES.has(name) || /\.(?:tmp|bak|swp)$/i.test(name) || name.endsWith('~');
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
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

function lstatSafe(filePath) {
  try {
    return lstatSync(filePath);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

function checkNodeRuntime() {
  const major = Number(process.versions.node.split('.')[0] || 0);
  const hasWs = typeof globalThis.WebSocket === 'function';
  if (major < 22 || !hasWs) {
    console.warn(
      `Warning: running Node ${process.versions.node} (WebSocket=${hasWs}). ` +
      'Standalone sidecar CDP bridge requires unflagged globalThis.WebSocket (Node >= 22.0.0).'
    );
  }
}

function assertNoSymlinkBelow(boundaryDir, candidatePath) {
  const rel = relative(boundaryDir, candidatePath);
  if (rel.startsWith('..') || resolve(boundaryDir, rel) !== resolve(candidatePath)) {
    throw new Error(`Path escapes install boundary: ${candidatePath}`);
  }
  if (!rel) return;
  const parts = rel.split(/[\\/]+/).filter(Boolean);
  let cur = boundaryDir;
  for (const part of parts) {
    cur = join(cur, part);
    const st = lstatSafe(cur);
    if (!st) break;
    if (st.isSymbolicLink()) {
      const err = new Error(`Refusing to follow symlink inside install target: ${cur}`);
      err.code = 'ESYMLINK';
      throw err;
    }
  }
}

function retryFsOp(op) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      return op();
    } catch (err) {
      lastErr = err;
      if (err?.code !== 'EPERM' && err?.code !== 'EBUSY' && err?.code !== 'EACCES') throw err;
      if (attempt < 5) sleepSyncMs(15 * attempt);
    }
  }
  throw lastErr;
}

function collectSourceFiles() {
  const ordered = [];
  const addFile = rel => {
    const srcPath = join(rootDir, rel);
    const st = lstatSafe(srcPath);
    if (!st) return;
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing to package symlink source file: ${rel}`);
    }
    if (!st.isFile()) {
      throw new Error(`Expected regular file for ${rel}`);
    }
    ordered.push({ rel: rel.replace(/\\/g, '/'), srcPath });
  };

  const walkDir = relDir => {
    const dirPath = join(rootDir, relDir);
    const st = lstatSafe(dirPath);
    if (!st) return;
    if (st.isSymbolicLink()) {
      throw new Error(`Refusing to package symlink source directory: ${relDir}`);
    }
    if (!st.isDirectory()) return;
    const names = readdirSync(dirPath).sort();
    for (const name of names) {
      if (isJunkName(name)) continue;
      const childRel = join(relDir, name).replace(/\\/g, '/');
      const childPath = join(rootDir, childRel);
      const cst = lstatSafe(childPath);
      if (!cst) continue;
      if (cst.isSymbolicLink()) {
        throw new Error(`Refusing to package symlink inside source tree: ${childRel}`);
      }
      if (cst.isDirectory()) walkDir(childRel);
      else if (cst.isFile()) ordered.push({ rel: childRel, srcPath: childPath });
    }
  };

  for (const rel of INCLUDE_FILES) addFile(rel);
  for (const relDir of INCLUDE_DIRS) walkDir(relDir);
  for (const rel of RUNTIME_SCRIPTS) addFile(rel);
  for (const rel of FINAL_MANIFESTS) addFile(rel);
  return ordered;
}

function collectExtraneousEntries(desiredSet) {
  const extraFiles = [];
  const extraDirs = [];
  const scanDir = (relDir, pruneAllUnknown) => {
    const absDir = relDir ? join(targetDir, relDir) : targetDir;
    const st = lstatSafe(absDir);
    if (!st) return;
    if (st.isSymbolicLink()) {
      const err = new Error(`Refusing to inspect symlinked directory: ${absDir}`);
      err.code = 'ESYMLINK';
      throw err;
    }
    if (!st.isDirectory()) return;
    for (const name of readdirSync(absDir).sort()) {
      const childRel = (relDir ? `${relDir}/${name}` : name).replace(/\\/g, '/');
      const childAbs = join(targetDir, childRel);
      const cst = lstatSafe(childAbs);
      if (!cst) continue;
      if (cst.isSymbolicLink()) {
        const err = new Error(`Refusing to traverse or delete symlink inside install target: ${childAbs}`);
        err.code = 'ESYMLINK';
        throw err;
      }
      if (cst.isDirectory()) {
        if (pruneAllUnknown) {
          scanDir(childRel, true);
          if (![...desiredSet].some(p => p.startsWith(`${childRel}/`))) {
            extraDirs.push(childRel);
          }
        }
      } else if (cst.isFile()) {
        if (pruneAllUnknown && !desiredSet.has(childRel)) {
          extraFiles.push(childRel);
        } else if (!pruneAllUnknown && (STALE_TMP_RE.test(name) || isJunkName(name))) {
          extraFiles.push(childRel);
        }
      }
    }
  };

  scanDir('', false);
  for (const dir of [...INCLUDE_DIRS, 'scripts']) {
    scanDir(dir, true);
  }
  return { extraFiles, extraDirs };
}

function ensureDirTracked(dirPath, createdDirs) {
  const missing = [];
  let cur = dirPath;
  while (cur !== targetBase && cur !== dirname(cur)) {
    const st = lstatSafe(cur);
    if (st) {
      if (st.isSymbolicLink()) {
        const err = new Error(`Refusing to traverse symlink directory: ${cur}`);
        err.code = 'ESYMLINK';
        throw err;
      }
      if (!st.isDirectory()) {
        throw new Error(`Expected directory but found file: ${cur}`);
      }
      break;
    }
    missing.push(cur);
    cur = dirname(cur);
  }
  for (let i = missing.length - 1; i >= 0; i -= 1) {
    mkdirSync(missing[i]);
    createdDirs.push(missing[i]);
  }
}

function printNextSteps() {
  const dataDir = resolvePluginDataDir({ env: process.env });
  console.log(`Repo: ${REPO_NAME} | Canonical Antigravity plugin ID: ${PLUGIN_ID}`);
  console.log(`Data directory: ${dataDir}`);
  console.log('Next steps:');
  console.log('  1. Enable "Codex Effort Slider" in Antigravity Desktop -> Plugins -> Installed (or restart if newly installed).');
  if (process.platform === 'darwin') {
    console.log('  2. Ensure Antigravity runs with --remote-debugging-port=0 (e.g. open -a "Antigravity" --args --remote-debugging-port=0).');
  } else if (process.platform === 'win32') {
    console.log('  2. Ensure Antigravity runs with --remote-debugging-port=0 (automated if agy-powertools is installed).');
  } else {
    console.log('  2. Ensure Antigravity runs with --remote-debugging-port=0 (e.g. antigravity --remote-debugging-port=0).');
  }
  console.log('  3. Run `npm run doctor` to inspect local health, bundle sync, and DevToolsActivePort status.');
}

function readBundleHashes() {
  const srcFile = join(rootDir, 'src', 'codex-effort-slider.js');
  const payFile = join(rootDir, 'sidecars', 'codex-slider', 'payload.js');
  if (!existsSync(srcFile)) {
    console.error(`Missing source bundle: ${srcFile}`);
    process.exit(1);
  }
  if (!existsSync(payFile)) {
    console.error(`Missing payload bundle: ${payFile}. Run \`npm run sync\` first.`);
    process.exit(1);
  }
  return {
    srcHash: sha256(readFileSync(srcFile)),
    payHash: sha256(readFileSync(payFile)),
  };
}

function runStatus() {
  const { srcHash, payHash } = readBundleHashes();
  const st = lstatSafe(targetDir);
  if (!st) {
    console.log(`Status: NOT INSTALLED (${PLUGIN_ID})`);
    console.log(`Expected path: ${targetDir}`);
    console.log(`Repo: ${REPO_NAME} v${PLUGIN_VERSION} (src sha256:${srcHash.slice(0, 16)}, payload sha256:${payHash.slice(0, 16)})`);
    process.exit(1);
  }
  if (st.isSymbolicLink() || !st.isDirectory()) {
    console.error(`Status: UNSAFE TARGET (${targetDir} is not a regular directory)`);
    process.exit(1);
  }

  let installedVersion = null;
  let installedName = null;
  const manifestPath = join(targetDir, 'plugin.json');
  if (existsSync(manifestPath)) {
    try {
      const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
      installedVersion = m.version || null;
      installedName = m.name || null;
    } catch {
      installedVersion = 'invalid-json';
    }
  }

  const installedPayloadPath = join(targetDir, 'sidecars', 'codex-slider', 'payload.js');
  const installedPayHash = existsSync(installedPayloadPath) ? sha256(readFileSync(installedPayloadPath)) : null;
  const desired = collectSourceFiles();
  const missing = desired.filter(item => !existsSync(join(targetDir, item.rel))).map(item => item.rel);
  const modified = desired.filter(item => {
    const dest = join(targetDir, item.rel);
    if (!existsSync(dest)) return false;
    return sha256(readFileSync(dest)) !== sha256(readFileSync(item.srcPath));
  }).map(item => item.rel);

  const inSync =
    srcHash === payHash &&
    installedName === PLUGIN_ID &&
    installedVersion === PLUGIN_VERSION &&
    installedPayHash === srcHash &&
    missing.length === 0 &&
    modified.length === 0;

  console.log(`Status: ${inSync ? 'INSTALLED & IN SYNC' : 'INSTALLED (DRIFTED)'}`);
  console.log(`Plugin ID: ${PLUGIN_ID} (repo: ${REPO_NAME})`);
  console.log(`Install path: ${targetDir}`);
  console.log(`Version: installed=${installedVersion ?? 'missing'} repo=${PLUGIN_VERSION}`);
  console.log(`Payload sha256: installed=${installedPayHash ? installedPayHash.slice(0, 16) : 'missing'} repo=${payHash.slice(0, 16)} src=${srcHash.slice(0, 16)}`);
  if (missing.length > 0) console.log(`Missing files: ${missing.join(', ')}`);
  if (modified.length > 0) console.log(`Modified files: ${modified.join(', ')}`);
  console.log(`Data directory: ${resolvePluginDataDir({ env: process.env })}`);
  process.exit(inSync ? 0 : 1);
}

if (statusMode) {
  runStatus();
}

checkNodeRuntime();

const { srcHash, payHash } = readBundleHashes();
if (srcHash !== payHash) {
  console.error('Refusing to install: sidecars/codex-slider/payload.js is out of sync with src/codex-effort-slider.js. Run `npm run sync` first.');
  process.exit(1);
}

const sourceEntries = collectSourceFiles();
const desiredSet = new Set(sourceEntries.map(item => item.rel));

// Pre-flight symlink & source read checks before any write occurs.
const staged = [];
try {
  assertNoSymlinkBelow(targetBase, targetDir);
  for (const item of sourceEntries) {
    const destPath = join(targetDir, item.rel);
    assertNoSymlinkBelow(targetDir, destPath);
    const data = readFileSync(item.srcPath);
    const existingSt = lstatSafe(destPath);
    if (existingSt && !existingSt.isFile()) {
      throw new Error(`Destination path exists and is not a regular file: ${destPath}`);
    }
    const existingData = existingSt ? readFileSync(destPath) : null;
    const desiredMode = process.platform !== 'win32' && EXECUTABLE_REL_PATHS.has(item.rel) ? 0o755 : 0o644;
    const action = !existingSt
      ? 'create'
      : (sha256(existingData) === sha256(data) ? 'unchanged' : 'update');
    const needsChmod = Boolean(
      process.platform !== 'win32' &&
      EXECUTABLE_REL_PATHS.has(item.rel) &&
      action === 'unchanged' &&
      existingSt &&
      (existingSt.mode & 0o777) !== 0o755
    );
    staged.push({
      rel: item.rel,
      destPath,
      data,
      existingMode: existingSt?.mode ?? null,
      existingData,
      action,
      needsChmod,
      mode: desiredMode,
    });
  }
} catch (err) {
  console.error(`Install aborted during pre-flight check: ${err.message}`);
  process.exit(1);
}

let extraneous;
try {
  extraneous = collectExtraneousEntries(desiredSet);
} catch (err) {
  console.error(`Install aborted while scanning target directory: ${err.message}`);
  process.exit(1);
}

if (dryRun) {
  const creates = staged.filter(s => s.action === 'create').map(s => s.rel);
  const updates = staged.filter(s => s.action === 'update').map(s => s.rel);
  const unchanged = staged.filter(s => s.action === 'unchanged').map(s => s.rel);
  console.log(`[dry-run] Would install ${PLUGIN_ID} v${PLUGIN_VERSION} (repo: ${REPO_NAME}) into: ${targetDir}`);
  const chmodOnly = staged.filter(s => s.needsChmod).map(s => s.rel);
  if (creates.length) console.log(`  create (${creates.length}): ${creates.join(', ')}`);
  if (updates.length) console.log(`  update (${updates.length}): ${updates.join(', ')}`);
  if (chmodOnly.length) console.log(`  chmod 0755 (${chmodOnly.length}): ${chmodOnly.join(', ')}`);
  if (unchanged.length) console.log(`  unchanged (${unchanged.length})`);
  if (extraneous.extraFiles.length) console.log(`  remove files (${extraneous.extraFiles.length}): ${extraneous.extraFiles.join(', ')}`);
  if (extraneous.extraDirs.length) console.log(`  remove dirs (${extraneous.extraDirs.length}): ${extraneous.extraDirs.join(', ')}`);
  console.log('[dry-run] Zero filesystem changes made.');
  process.exit(0);
}

const createdDirs = [];
const tempFiles = [];
const backups = new Map();
const modeBackups = new Map();
const createdFiles = [];
const removedBackups = new Map();
const removedDirs = [];
const nonce = randomBytes(4).toString('hex');

function cleanupTempFiles() {
  for (const tmpPath of tempFiles) {
    try {
      if (lstatSafe(tmpPath)) unlinkSync(tmpPath);
    } catch {}
  }
  tempFiles.length = 0;
}

function rollback() {
  cleanupTempFiles();
  for (const [rel, mode] of modeBackups.entries()) {
    try {
      chmodSync(join(targetDir, rel), mode & 0o777);
    } catch {}
  }
  for (const rel of [...createdFiles].reverse()) {
    try {
      const destPath = join(targetDir, rel);
      if (lstatSafe(destPath)) unlinkSync(destPath);
    } catch {}
  }
  for (const [rel, backup] of backups.entries()) {
    try {
      const destPath = join(targetDir, rel);
      mkdirSync(dirname(destPath), { recursive: true });
      const restoreTmp = `${destPath}.rollback.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
      writeFileSync(restoreTmp, backup.data);
      if (process.platform !== 'win32' && backup.mode !== null) {
        try { chmodSync(restoreTmp, backup.mode & 0o777); } catch {}
      }
      retryFsOp(() => renameSync(restoreTmp, destPath));
    } catch {}
  }
  for (const relDir of [...removedDirs].reverse()) {
    try { mkdirSync(join(targetDir, relDir), { recursive: true }); } catch {}
  }
  for (const [rel, backup] of removedBackups.entries()) {
    try {
      const destPath = join(targetDir, rel);
      mkdirSync(dirname(destPath), { recursive: true });
      writeFileSync(destPath, backup.data);
      if (process.platform !== 'win32' && backup.mode !== null) {
        try { chmodSync(destPath, backup.mode & 0o777); } catch {}
      }
    } catch {}
  }
  for (let i = createdDirs.length - 1; i >= 0; i -= 1) {
    try { rmdirSync(createdDirs[i]); } catch {}
  }
}

try {
  if (!lstatSafe(targetBase)) {
    mkdirSync(targetBase, { recursive: true });
  }
  ensureDirTracked(targetDir, createdDirs);

  // Stage all changed files as temp files first before swapping any live path.
  const toApply = staged.filter(s => s.action !== 'unchanged');
  for (const item of toApply) {
    ensureDirTracked(dirname(item.destPath), createdDirs);
    const tmpPath = `${item.destPath}.${process.pid}.${nonce}.tmp`;
    tempFiles.push(tmpPath);
    writeFileSync(tmpPath, item.data);
    if (process.platform !== 'win32') {
      try { chmodSync(tmpPath, item.mode); } catch {}
    }
    item.tmpPath = tmpPath;
  }

  // Atomically swap in dependency order (hooks.json and plugin.json last).
  for (const item of toApply) {
    if (item.existingData !== null) {
      backups.set(item.rel, { data: item.existingData, mode: item.existingMode });
    }
    retryFsOp(() => renameSync(item.tmpPath, item.destPath));
    if (item.existingData === null) {
      createdFiles.push(item.rel);
    }
    const idx = tempFiles.indexOf(item.tmpPath);
    if (idx !== -1) tempFiles.splice(idx, 1);
  }

  // Repair POSIX 0o755 executable bits on unchanged runtime scripts whose permissions drifted.
  for (const item of staged) {
    if (!item.needsChmod) continue;
    modeBackups.set(item.rel, item.existingMode);
    retryFsOp(() => chmodSync(item.destPath, item.mode));
  }

  // Prune extraneous files/dirs inside managed folders and stale root temp/junk files.
  for (const rel of extraneous.extraFiles) {
    const absPath = join(targetDir, rel);
    const st = lstatSafe(absPath);
    if (!st || st.isSymbolicLink() || !st.isFile()) continue;
    removedBackups.set(rel, { data: readFileSync(absPath), mode: st.mode });
    retryFsOp(() => unlinkSync(absPath));
  }
  for (const relDir of extraneous.extraDirs) {
    const absDir = join(targetDir, relDir);
    const st = lstatSafe(absDir);
    if (!st || st.isSymbolicLink() || !st.isDirectory()) continue;
    retryFsOp(() => rmdirSync(absDir));
    removedDirs.push(relDir);
  }
} catch (err) {
  rollback();
  if (err?.code === 'EBUSY' || err?.code === 'EPERM' || err?.code === 'EACCES') {
    console.error(`Could not install ${PLUGIN_ID} into ${targetDir} because a file is currently locked by a running Antigravity sidecar. Rolled back partial changes. Disable the plugin in Antigravity (Plugins -> Installed) or close Antigravity, then re-run install.`);
    process.exit(1);
  }
  console.error(`Install failed and rolled back partial changes: ${err.message}`);
  process.exit(1);
}

console.log(`Installed ${PLUGIN_ID} v${PLUGIN_VERSION} side-by-side into: ${targetDir}`);
console.log('Zero modifications made to app.asar, agy-powertools, or config.json.');
printNextSteps();
