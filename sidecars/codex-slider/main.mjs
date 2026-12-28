import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createConfigStore, PLUGIN_VERSION } from '../../lib/store.mjs';
import { createCdpBridge } from '../../lib/cdp-bridge.mjs';
import { startWebUi } from '../../lib/web-ui.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const payloadPath = join(__dirname, 'payload.js');

const store = createConfigStore();
const bridge = createCdpBridge({
  store,
  payloadPath,
  onLog: msg => console.log(`[codex-effort-slider] ${msg}`),
});

const web = await startWebUi({ store, bridge });
bridge.start();

store.writeRuntime({
  version: PLUGIN_VERSION,
  port: web.port,
  dataDir: store.dataDir,
  startedAt: new Date().toISOString(),
});

console.log(`[codex-effort-slider] Sidecar ready on http://127.0.0.1:${web.port}`);

let shuttingDown = false;
async function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  const hardTimer = setTimeout(() => {
    try { store.clearRuntime?.(); } catch {}
    process.exit(exitCode);
  }, 4000);
  hardTimer.unref?.();
  await bridge.stop({ disposeWindows: true }).catch(() => {});
  await web.close().catch(() => {});
  try { store.clearRuntime?.(); } catch {}
  clearTimeout(hardTimer);
  process.exit(exitCode);
}

process.on('SIGTERM', () => void shutdown(0));
process.on('SIGINT', () => void shutdown(0));
process.on('SIGBREAK', () => void shutdown(0));
process.on('disconnect', () => void shutdown(0));
process.on('unhandledRejection', err => {
  console.error('[codex-effort-slider] Unhandled rejection:', err instanceof Error ? err.message : String(err));
  void shutdown(1);
});
process.on('uncaughtException', err => {
  console.error('[codex-effort-slider] Uncaught exception:', err?.message || err);
  void shutdown(1);
});
