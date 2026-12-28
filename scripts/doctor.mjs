import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, PLUGIN_VERSION, resolvePluginDataDir } from '../lib/store.mjs';

const REPO_NAME = 'agy-infinity';
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
let jsonMode = false;
for (const arg of args) {
  if (arg === '--json') {
    jsonMode = true;
  } else if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/doctor.mjs [--json]');
    console.log('  Read-only, zero-network local health check for agy-infinity.');
    process.exit(0);
  } else {
    console.error(`Unknown option: ${arg}`);
    console.error('Usage: node scripts/doctor.mjs [--json]');
    process.exit(1);
  }
}

function sha256Short(buf) {
  return createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

function readJsonSafe(filePath, maxBytes = 512 * 1024) {
  try {
    const st = statSync(filePath);
    if (!st.isFile()) return { ok: false, error: 'not a file', size: st.size };
    if (st.size > maxBytes) return { ok: false, error: `exceeds ${maxBytes} bytes`, size: st.size };
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    return { ok: true, data: parsed, size: st.size, mtime: st.mtime.toISOString() };
  } catch (err) {
    return { ok: false, error: err?.code === 'ENOENT' ? 'missing' : err.message };
  }
}

function resolveDevToolsPortCandidatesLocal() {
  const out = [];
  const explicitFile = String(process.env.ANTIGRAVITY_CDP_PORT_FILE || process.env.ANTIGRAVITY_DEVTOOLS_PORT_FILE || '').trim();
  if (explicitFile) out.push(explicitFile);
  const userDataDir = String(process.env.ANTIGRAVITY_USER_DATA_DIR || '').trim();
  if (userDataDir) out.push(join(userDataDir, 'DevToolsActivePort'));
  const home = homedir();
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || join(home, 'AppData', 'Roaming');
    const localAppData = process.env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    out.push(
      join(appData, 'Antigravity', 'DevToolsActivePort'),
      join(localAppData, 'Antigravity', 'DevToolsActivePort')
    );
  } else if (process.platform === 'darwin') {
    out.push(join(home, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
  } else {
    const xdg = process.env.XDG_CONFIG_HOME || join(home, '.config');
    out.push(join(xdg, 'Antigravity', 'DevToolsActivePort'));
  }
  return [...new Set(out)];
}

function parsePortFirstLine(text) {
  const first = String(text || '').split(/\r?\n/, 1)[0].trim();
  if (!/^\d+$/.test(first)) return null;
  const port = Number(first);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

const checks = [];
function addCheck(id, status, message, details = {}) {
  checks.push({ id, status, message, details });
}

// 1. Node runtime & WebSocket availability
const nodeMajor = Number(process.versions.node.split('.')[0] || 0);
const hasWebSocket = typeof globalThis.WebSocket === 'function';
if (nodeMajor >= 22 && hasWebSocket) {
  addCheck('node', 'ok', `Node ${process.versions.node} with native globalThis.WebSocket`, {
    version: process.versions.node,
    major: nodeMajor,
    hasWebSocket,
  });
} else if (nodeMajor >= 20 && hasWebSocket) {
  addCheck('node', 'warn', `Node ${process.versions.node} has WebSocket (probably via flag); >=22.0.0 recommended`, {
    version: process.versions.node,
    major: nodeMajor,
    hasWebSocket,
  });
} else if (nodeMajor >= 20) {
  addCheck('node', 'warn', `Node ${process.versions.node} lacks unflagged globalThis.WebSocket; sidecar CDP bridge requires Node >=22.0.0`, {
    version: process.versions.node,
    major: nodeMajor,
    hasWebSocket,
  });
} else {
  addCheck('node', 'fail', `Unsupported Node ${process.versions.node}; require >=22.0.0`, {
    version: process.versions.node,
    major: nodeMajor,
    hasWebSocket,
  });
}

// 2. Bundle sync
const srcPath = join(rootDir, 'src', 'codex-effort-slider.js');
const payPath = join(rootDir, 'sidecars', 'codex-slider', 'payload.js');
let repoPayHash = null;
if (!existsSync(srcPath) || !existsSync(payPath)) {
  addCheck('bundleSync', 'fail', 'Missing src/codex-effort-slider.js or sidecars/codex-slider/payload.js', {
    srcExists: existsSync(srcPath),
    payloadExists: existsSync(payPath),
  });
} else {
  const srcHash = sha256Short(readFileSync(srcPath));
  const payHash = sha256Short(readFileSync(payPath));
  repoPayHash = payHash;
  if (srcHash === payHash) {
    addCheck('bundleSync', 'ok', `src and payload.js match (sha256:${payHash})`, { srcHash, payloadHash: payHash });
  } else {
    addCheck('bundleSync', 'fail', `payload.js out of sync (src:${srcHash}, payload:${payHash}); run npm run sync`, {
      srcHash,
      payloadHash: payHash,
    });
  }
}

// 3. Manifests parity
const pluginJson = readJsonSafe(join(rootDir, 'plugin.json'));
const pkgJson = readJsonSafe(join(rootDir, 'package.json'));
const sidecarJson = readJsonSafe(join(rootDir, 'sidecars', 'codex-slider', 'sidecar.json'));
if (!pluginJson.ok || !pkgJson.ok || !sidecarJson.ok) {
  addCheck('manifests', 'fail', 'One or more manifest JSON files are missing or invalid', {
    pluginJson: pluginJson.ok ? 'ok' : pluginJson.error,
    packageJson: pkgJson.ok ? 'ok' : pkgJson.error,
    sidecarJson: sidecarJson.ok ? 'ok' : sidecarJson.error,
  });
} else {
  const nameOk = pluginJson.data.name === PLUGIN_ID && pkgJson.data.name === PLUGIN_ID;
  const verOk = pluginJson.data.version === PLUGIN_VERSION && pkgJson.data.version === PLUGIN_VERSION;
  const sidecarDir = join(rootDir, 'sidecars', 'codex-slider');
  const sidecarEntry = Array.isArray(sidecarJson.data.args) && typeof sidecarJson.data.args[0] === 'string'
    ? resolve(sidecarDir, sidecarJson.data.args[0])
    : '';
  const sidecarRel = sidecarEntry ? relative(sidecarDir, sidecarEntry) : '..';
  const sidecarTargetOk = Boolean(sidecarEntry && !sidecarRel.startsWith('..') && !isAbsolute(sidecarRel) && existsSync(sidecarEntry));
  if (nameOk && verOk && sidecarTargetOk) {
    addCheck('manifests', 'ok', `Manifests aligned (${PLUGIN_ID} v${PLUGIN_VERSION})`, {
      pluginName: pluginJson.data.name,
      packageName: pkgJson.data.name,
      version: PLUGIN_VERSION,
      sidecarEntryOk: true,
    });
  } else {
    addCheck('manifests', 'fail', 'Manifest ID/version mismatch or invalid sidecar entry', {
      nameOk,
      verOk,
      sidecarTargetOk,
      pluginName: pluginJson.data.name,
      packageName: pkgJson.data.name,
      pluginVersion: pluginJson.data.version,
      packageVersion: pkgJson.data.version,
      storeVersion: PLUGIN_VERSION,
    });
  }
}

// 4. Hooks sanity
const hooksJson = readJsonSafe(join(rootDir, 'hooks.json'));
if (!hooksJson.ok) {
  addCheck('hooks', 'fail', `hooks.json invalid: ${hooksJson.error}`);
} else {
  const group = hooksJson.data?.['codex-persistent-mode'];
  const phases = ['PreInvocation', 'Stop'];
  const issues = [];
  if (!group) {
    issues.push('missing codex-persistent-mode group');
  } else {
    if (typeof group.enabled !== 'boolean') issues.push('enabled must be boolean');
    for (const phase of phases) {
      const list = group[phase];
      if (!Array.isArray(list) || list.length === 0) {
        issues.push(`${phase} must be a non-empty array`);
        continue;
      }
      for (const h of list) {
        const m = typeof h?.command === 'string' ? /^node\s+(?:\.\/)?([^\s'"]+)$/.exec(h.command.trim()) : null;
        if (!m) {
          issues.push(`${phase} invalid command: ${h?.command}`);
          continue;
        }
        const resolvedTarget = resolve(rootDir, m[1]);
        const relTarget = relative(rootDir, resolvedTarget);
        if (relTarget.startsWith('..') || isAbsolute(relTarget) || !existsSync(resolvedTarget)) {
          issues.push(`${phase} missing or escaping target: ${m[1]}`);
        }
      }
    }
  }
  if (issues.length === 0) {
    addCheck('hooks', 'ok', `hooks.json valid (enabled=${group.enabled})`, {
      enabled: group.enabled,
      preInvocationHandlers: group.PreInvocation.length,
      stopHandlers: group.Stop.length,
    });
  } else {
    addCheck('hooks', 'fail', `hooks.json issues: ${issues.join('; ')}`, { issues });
  }
}

// 5. Installed plugin directory
const rawPluginsDir = process.env.AGY_PLUGINS_DIR;
const pluginsBase = resolve((rawPluginsDir && rawPluginsDir.trim()) || join(homedir(), '.gemini', 'config', 'plugins'));
const installDir = resolve(pluginsBase, PLUGIN_ID);
let installSt = null;
try {
  installSt = lstatSync(installDir);
} catch (err) {
  if (err?.code !== 'ENOENT') {
    addCheck('installation', 'warn', `Could not stat install dir: ${err.message}`, { installDir });
  }
}
if (!installSt) {
  addCheck('installation', 'warn', `Not installed yet at ${installDir} (run npm run install:plugin)`, { installDir, installed: false });
} else if (installSt.isSymbolicLink() || !installSt.isDirectory()) {
  addCheck('installation', 'warn', `Install target is not a regular directory: ${installDir}`, {
    installDir,
    isSymlink: installSt.isSymbolicLink(),
  });
} else {
  const instManifest = readJsonSafe(join(installDir, 'plugin.json'));
  const instPayload = join(installDir, 'sidecars', 'codex-slider', 'payload.js');
  const instMain = join(installDir, 'sidecars', 'codex-slider', 'main.mjs');
  const instHook = join(installDir, 'scripts', 'persistent-hook.mjs');
  const instHooksJson = join(installDir, 'hooks.json');
  const instPayHash = existsSync(instPayload) ? sha256Short(readFileSync(instPayload)) : null;
  const requiredPresent = existsSync(instMain) && existsSync(instHook) && existsSync(instHooksJson) && Boolean(instPayHash);
  const upToDate = requiredPresent && instManifest.ok && instManifest.data.name === PLUGIN_ID && instManifest.data.version === PLUGIN_VERSION && (!repoPayHash || instPayHash === repoPayHash);
  addCheck('installation', upToDate ? 'ok' : 'warn', upToDate
    ? `Installed v${instManifest.data.version} and in sync at ${installDir}`
    : `Installed copy at ${installDir} differs from repo or is missing files (re-run npm run install:plugin)`, {
    installDir,
    installed: true,
    installedName: instManifest.ok ? instManifest.data.name : null,
    installedVersion: instManifest.ok ? instManifest.data.version : null,
    installedPayloadHash: instPayHash,
    repoPayloadHash: repoPayHash,
    requiredPresent,
  });
}

// 6. DevToolsActivePort candidates (read-only, no port probing)
const candidates = resolveDevToolsPortCandidatesLocal().map(filePath => {
  if (!existsSync(filePath)) return { path: filePath, exists: false };
  try {
    const st = statSync(filePath);
    const text = readFileSync(filePath, 'utf8');
    const port = parsePortFirstLine(text);
    return {
      path: filePath,
      exists: true,
      nonEmpty: text.trim().length > 0,
      port,
      size: st.size,
      mtime: st.mtime.toISOString(),
    };
  } catch (err) {
    return { path: filePath, exists: true, error: err.message };
  }
});
const activeCandidates = candidates.filter(c => c.exists && c.nonEmpty && c.port);
if (activeCandidates.length > 0) {
  addCheck('devToolsPorts', 'ok', `Found ${activeCandidates.length} valid DevToolsActivePort file(s) (no network probe performed)`, {
    candidates,
  });
} else {
  const hint = process.platform === 'darwin'
    ? 'open -a "Antigravity" --args --remote-debugging-port=0'
    : 'Launch Antigravity with --remote-debugging-port=0';
  addCheck('devToolsPorts', 'warn', `No valid DevToolsActivePort file found (${hint})`, { candidates });
}

// 7. plugin_data directory health (privacy-safe summaries only)
const dataDir = resolvePluginDataDir({ env: process.env });
const summarizeDataFile = (name, summarizer) => {
  const p = join(dataDir, name);
  const res = readJsonSafe(p);
  if (!res.ok) return { exists: res.error !== 'missing', valid: false, status: res.error, size: res.size ?? 0 };
  return { exists: true, valid: true, size: res.size, mtime: res.mtime, summary: summarizer(res.data) };
};

const dataExists = existsSync(dataDir);
const settingsInfo = dataExists ? summarizeDataFile('settings.json', d => ({
  v: d?.v ?? null,
  enabled: typeof d?.enabled === 'boolean' ? d.enabled : null,
  persistentMode: typeof d?.persistentMode === 'boolean' ? d.persistentMode : null,
  persistentStrategy: typeof d?.persistentStrategy === 'string' ? d.persistentStrategy : null,
  persistentMaxRounds: typeof d?.persistentMaxRounds === 'number' ? d.persistentMaxRounds : null,
  language: typeof d?.language === 'string' ? d.language : null,
})) : { exists: false };
const runtimeInfo = dataExists ? summarizeDataFile('runtime.json', d => ({
  version: typeof d?.version === 'string' ? d.version : null,
  port: typeof d?.port === 'number' ? d.port : null,
  pid: typeof d?.pid === 'number' ? d.pid : null,
  updatedAt: typeof d?.updatedAt === 'string' ? d.updatedAt : null,
})) : { exists: false };
const sessionsInfo = dataExists ? summarizeDataFile('persistent-sessions.json', d => ({
  v: d?.v ?? null,
  trackedSessions: d?.sessions && typeof d.sessions === 'object' && !Array.isArray(d.sessions)
    ? Object.keys(d.sessions).length
    : 0,
  updatedAt: typeof d?.updatedAt === 'string' ? d.updatedAt : null,
})) : { exists: false };

const corruptFiles = [
  ['settings.json', settingsInfo],
  ['runtime.json', runtimeInfo],
  ['persistent-sessions.json', sessionsInfo],
].filter(([, info]) => info.exists && !info.valid).map(([name]) => name);

if (corruptFiles.length > 0) {
  addCheck('pluginData', 'warn', `Corrupt or unreadable plugin_data file(s): ${corruptFiles.join(', ')}`, {
    dataDir,
    exists: dataExists,
    settings: settingsInfo,
    runtime: runtimeInfo,
    persistentSessions: sessionsInfo,
  });
} else {
  addCheck('pluginData', 'ok', dataExists ? `plugin_data directory healthy at ${dataDir}` : `plugin_data not initialized yet (${dataDir})`, {
    dataDir,
    exists: dataExists,
    settings: settingsInfo,
    runtime: runtimeInfo,
    persistentSessions: sessionsInfo,
  });
}

const hasFail = checks.some(c => c.status === 'fail');
const hasWarn = checks.some(c => c.status === 'warn');
const overall = hasFail ? 'fail' : (hasWarn ? 'warn' : 'ok');

if (jsonMode) {
  console.log(JSON.stringify({
    ok: !hasFail,
    status: overall,
    generatedAt: new Date().toISOString(),
    repoName: REPO_NAME,
    pluginId: PLUGIN_ID,
    version: PLUGIN_VERSION,
    platform: process.platform,
    checks,
  }, null, 2));
} else {
  console.log(`agy-infinity doctor (${PLUGIN_ID} v${PLUGIN_VERSION}, ${process.platform})`);
  for (const c of checks) {
    const tag = c.status === 'ok' ? '[OK]' : (c.status === 'warn' ? '[WARN]' : '[FAIL]');
    console.log(`${tag} ${c.id}: ${c.message}`);
  }
  console.log(`Result: ${overall.toUpperCase()}`);
}

process.exit(hasFail ? 1 : 0);
