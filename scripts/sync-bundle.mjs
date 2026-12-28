import { createHash, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcPath = join(rootDir, 'src', 'codex-effort-slider.js');
const destPath = join(rootDir, 'sidecars', 'codex-slider', 'payload.js');

const args = process.argv.slice(2);
let checkOnly = false;
for (const arg of args) {
  if (arg === '--check') {
    checkOnly = true;
  } else if (arg === '--help' || arg === '-h') {
    console.log('Usage: node scripts/sync-bundle.mjs [--check]');
    console.log('  (default)  Atomically sync src/codex-effort-slider.js -> sidecars/codex-slider/payload.js');
    console.log('  --check    Verify files are identical without writing (exit 1 on drift)');
    process.exit(0);
  } else {
    console.error(`Unknown option: ${arg}`);
    console.error('Usage: node scripts/sync-bundle.mjs [--check]');
    process.exit(1);
  }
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

function atomicWriteFile(filePath, data) {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    writeFileSync(tmpPath, data);
    let lastErr = null;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        renameSync(tmpPath, filePath);
        return;
      } catch (err) {
        lastErr = err;
        if (err?.code !== 'EPERM' && err?.code !== 'EBUSY' && err?.code !== 'EACCES') throw err;
        if (attempt < 5) sleepSyncMs(15 * attempt);
      }
    }
    throw lastErr;
  } catch (err) {
    try { unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

if (!existsSync(srcPath)) {
  console.error(`Source bundle missing: ${srcPath}`);
  process.exit(1);
}

const srcBuf = readFileSync(srcPath);
const srcHash = sha256(srcBuf);
const srcShort = srcHash.slice(0, 16);

let destExists = false;
let destIsSymlink = false;
try {
  const st = lstatSync(destPath);
  destExists = true;
  destIsSymlink = st.isSymbolicLink();
} catch (err) {
  if (err?.code !== 'ENOENT') throw err;
}

if (destIsSymlink) {
  console.error(`Refusing to operate on symlinked destination: ${destPath}`);
  process.exit(1);
}

if (checkOnly) {
  if (!destExists) {
    console.error(`FAIL: sidecars/codex-slider/payload.js is missing (expected sha256:${srcShort}). Run \`npm run sync\`.`);
    process.exit(1);
  }
  const destHash = sha256(readFileSync(destPath));
  const destShort = destHash.slice(0, 16);
  if (srcHash !== destHash) {
    console.error(`FAIL: payload.js drift detected (src sha256:${srcShort}, payload sha256:${destShort}). Run \`npm run sync\`.`);
    process.exit(1);
  }
  console.log(`Bundle in sync (sha256:${srcShort})`);
  process.exit(0);
}

if (destExists) {
  const destHash = sha256(readFileSync(destPath));
  if (srcHash === destHash) {
    console.log(`payload.js already up to date (sha256:${srcShort})`);
    process.exit(0);
  }
}

atomicWriteFile(destPath, srcBuf);
console.log(`Synced payload.js (sha256:${srcShort})`);
