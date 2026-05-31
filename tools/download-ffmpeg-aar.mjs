#!/usr/bin/env node
/** Скачивает ffmpeg-kit AAR (Maven больше не отдаёт). Нужен для MP4 в APK. */
import { createWriteStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const libsDir = join(root, 'android', 'libs');
const outFile = join(libsDir, 'ffmpeg-kit-full-gpl.aar');
const url =
  'https://github.com/NooruddinLakhani/ffmpeg-kit-full-gpl/releases/download/v1.0.0/ffmpeg-kit-full-gpl.aar';

const MIN_BYTES = 50_000_000;

if (existsSync(outFile)) {
  const { size } = statSync(outFile);
  if (size >= MIN_BYTES) {
    console.log('[ffmpeg-aar] already present', outFile);
    process.exit(0);
  }
}

mkdirSync(libsDir, { recursive: true });
console.log('[ffmpeg-aar] downloading (~60 MB)...');

const res = await fetch(url, { redirect: 'follow' });
if (!res.ok) {
  console.error('[ffmpeg-aar] download failed', res.status, url);
  process.exit(1);
}

await pipeline(res.body, createWriteStream(outFile));
const { size } = statSync(outFile);
if (size < MIN_BYTES) {
  console.error('[ffmpeg-aar] file too small', size);
  process.exit(1);
}
console.log('[ffmpeg-aar] saved', outFile);
