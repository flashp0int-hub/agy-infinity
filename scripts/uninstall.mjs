import { existsSync, lstatSync, rmSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, parse, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, resolvePluginDataDir } from '../lib/store.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let keepSettings = false;
let dryRun = false;

for (const arg of args) {
  if (arg === '--keep-settings') {
    keepSettings = true;
  } else if (arg === '--dry-run') {
    dryRun = true;
  } else if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/uninstall.mjs [--keep-settings] [--dry-run]');
    console.log('  --keep-settings  Keep plugin_data settings, modelEfforts, and session history');
    console.log('  --dry-run        Print paths that would be removed without modifying disk');
    process.exit(0);
  } else {
    console.error(`Unknown option: ${arg}`);
    console.error('Refusing to uninstall with unrecognized flags to protect user settings.');
    console.error('Usage: node scripts/uninstall.mjs [--keep-settings] [--dry-run]');
    process.exit(1);
  }
}

const rawPluginsDir = process.env.AGY_PLUGINS_DIR;
if (rawPluginsDir !== undefined && !rawPluginsDir.trim()) {
  console.error('AGY_PLUGINS_DIR is set but empty/whitespace. Unset it or provide a valid directory path.');
  process.exit(1);
}
const rawDataDir = process.env.AGY_PLUGIN_DATA_DIR;
if (rawDataDir !== undefined && !rawDataDir.trim()) {
  console.error('AGY_PLUGIN_DATA_DIR is set but empty/whitespace. Unset it or provide a valid directory path.');
  process.exit(1);
}

const pluginsDir = resolve(rawPluginsDir?.trim() || join(homedir(), '.gemini', 'config', 'plugins'));
const pluginTarget = resolve(pluginsDir, PLUGIN_ID);
if (dirname(pluginTarget) !== pluginsDir || basename(pluginTarget) !== PLUGIN_ID) {
  console.error(`Refusing to remove unsafe plugin path: ${pluginTarget}`);
  process.exit(1);
}

const dataTarget = resolve(resolvePluginDataDir({ env: process.env }));

function isSameOrAncestor(candidate, target) {
  const normCand = process.platform === 'win32' ? candidate.toLowerCase() : candidate;
  const normTgt = process.platform === 'win32' ? target.toLowerCase() : target;
  if (normCand === normTgt) return true;
  const prefix = normCand.endsWith(sep) ? normCand : `${normCand}${sep}`;
  return normTgt.startsWith(prefix);
}

function validateDataTarget(target) {
  const home = resolve(homedir());
  const cwd = resolve(process.cwd());
  const parsed = parse(target);
  if (parsed.root === target) {
    return 'path is the filesystem root';
  }
  const protectedAncestors = [
    home,
    cwd,
    rootDir,
    resolve(home, '.gemini'),
    resolve(home, '.gemini', 'antigravity'),
    resolve(home, '.gemini', 'antigravity', 'plugin_data'),
    resolve(home, '.gemini', 'config'),
    resolve(home, '.gemini', 'config', 'plugins'),
  ];
  for (const p of protectedAncestors) {
    if (isSameOrAncestor(target, p)) {
      return `path matches or is an ancestor of protected directory ${p}`;
    }
  }
  const relFromRoot = target.slice(parsed.root.length).split(/[\\/]+/).filter(Boolean);
  if (relFromRoot.length < 2) {
    return 'path is too shallow (must be at least 2 segments below filesystem root)';
  }
  const base = basename(target);
  const baseLower = base.toLowerCase();
  if (baseLower === 'agy-powertools' || baseLower === 'agy-infinity') {
    return `refusing to remove "${base}" (sibling plugin or repository directory)`;
  }
  if (base !== PLUGIN_ID && !/agy-/i.test(base)) {
    return `directory basename "${base}" must match ${PLUGIN_ID} or contain "agy-" when AGY_PLUGIN_DATA_DIR is overridden`;
  }
  if (existsSync(join(target, '.git')) || existsSync(join(target, 'package.json'))) {
    return 'directory appears to be a git repository or npm package';
  }
  return '';
}

if (!keepSettings) {
  const errReason = validateDataTarget(dataTarget);
  if (errReason) {
    console.error(`Refusing to recursively remove plugin data directory (${dataTarget}): ${errReason}.`);
    console.error('Pass --keep-settings to uninstall only the plugin directory, or set AGY_PLUGIN_DATA_DIR to a dedicated plugin directory.');
    process.exit(1);
  }
}

function lstatSafe(targetPath) {
  try {
    return lstatSync(targetPath);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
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

function safeRemove(targetPath, label) {
  const st = lstatSafe(targetPath);
  if (!st) {
    console.log(`${label} not present: ${targetPath}`);
    return true;
  }
  if (st.isSymbolicLink()) {
    if (dryRun) {
      console.log(`[dry-run] Would unlink symlink for ${label} (without following target): ${targetPath}`);
      return true;
    }
    try {
      retryFsOp(() => unlinkSync(targetPath));
      console.log(`Unlinked symlink for ${label} (target untouched): ${targetPath}`);
      return true;
    } catch (err) {
      if (err?.code === 'EBUSY' || err?.code === 'EPERM' || err?.code === 'EACCES') {
        console.error(`Could not unlink symlink ${label} (${targetPath}): ${err.message}`);
        return false;
      }
      throw err;
    }
  }
  if (dryRun) {
    console.log(`[dry-run] Would remove ${label}: ${targetPath}`);
    return true;
  }
  try {
    retryFsOp(() => rmSync(targetPath, { recursive: true, force: true }));
    console.log(`Removed ${label}: ${targetPath}`);
    return true;
  } catch (err) {
    if (err?.code === 'EBUSY' || err?.code === 'EPERM' || err?.code === 'EACCES') {
      console.error(`Could not remove ${label} (${targetPath}) because a file is currently locked by a running Antigravity sidecar. Disable the plugin in Antigravity (Plugins -> Installed) or close Antigravity, then re-run uninstall.`);
      return false;
    }
    throw err;
  }
}

const okPlugin = safeRemove(pluginTarget, 'plugin directory');
const okData = keepSettings ? (console.log(`Keeping plugin data directory: ${dataTarget}`), true) : safeRemove(dataTarget, 'plugin data directory');
if (!okPlugin || !okData) process.exit(1);
