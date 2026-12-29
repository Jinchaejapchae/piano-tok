import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const srcDir = path.join(repoRoot, 'web', 'dist');
const dstDir = path.join(repoRoot, 'android', 'app', 'src', 'main', 'assets', 'www');

if (!fs.existsSync(srcDir)) {
  console.error(`[sync-web] Missing build output: ${srcDir}`);
  process.exit(1);
}

fs.rmSync(dstDir, { recursive: true, force: true });
fs.mkdirSync(dstDir, { recursive: true });
fs.cpSync(srcDir, dstDir, { recursive: true });
console.log(`[sync-web] Copied ${srcDir} -> ${dstDir}`);
