#!/usr/bin/env node
/**
 * Прописывает assets/icon.png в нативные ресурсы (expo prebuild).
 * build-apk-release.bat уже вызывает prebuild; этот скрипт — если меняли только иконки.
 */
import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const root = join(import.meta.dirname, '..');
const icon = join(root, 'assets', 'icon.png');

if (!existsSync(icon)) {
  console.error('[sync-app-icons] Нет assets/icon.png');
  process.exit(1);
}

console.log('[sync-app-icons] expo prebuild (android) — иконка и splash из app.json');
const r = spawnSync(
  'npx',
  ['expo', 'prebuild', '--platform', 'android', '--no-install'],
  { cwd: root, stdio: 'inherit', shell: true },
);

process.exit(r.status ?? 1);
