import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcPath = join(rootDir, 'src', 'codex-effort-slider.js');
const destPath = join(rootDir, 'sidecars', 'codex-slider', 'payload.js');

mkdirSync(dirname(destPath), { recursive: true });
copyFileSync(srcPath, destPath);

const hash = createHash('sha256').update(readFileSync(destPath)).digest('hex').slice(0, 16);
console.log(`Synced payload.js (sha256:${hash})`);
