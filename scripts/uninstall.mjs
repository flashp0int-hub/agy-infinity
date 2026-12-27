import { existsSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PLUGIN_ID, resolvePluginDataDir } from '../lib/store.mjs';

const keepSettings = process.argv.includes('--keep-settings');
const pluginsDir = process.env.AGY_PLUGINS_DIR || join(homedir(), '.gemini', 'config', 'plugins');
const pluginTarget = join(pluginsDir, PLUGIN_ID);
const dataTarget = resolvePluginDataDir({ env: process.env });

function safeRemove(targetPath, label) {
  if (!existsSync(targetPath)) {
    console.log(`${label} not present: ${targetPath}`);
    return true;
  }
  try {
    rmSync(targetPath, { recursive: true, force: true });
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
const okData = keepSettings ? true : safeRemove(dataTarget, 'plugin data directory');
if (!okPlugin || !okData) process.exit(1);
