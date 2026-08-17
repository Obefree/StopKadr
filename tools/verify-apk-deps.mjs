#!/usr/bin/env node
/** Проверка зависимостей перед release bundle (APK). */
import { existsSync } from 'fs';
import { join } from 'path';

const root = join(import.meta.dirname, '..');
const required = ['expo-navigation-bar', 'stopkadr-lenses'];

const missing = required.filter(
  (pkg) => !existsSync(join(root, 'node_modules', pkg, 'package.json')),
);

if (missing.length) {
  console.error('[verify-apk-deps] Missing in node_modules:', missing.join(', '));
  console.error('Run: npm install');
  console.error('Or: npx expo install expo-navigation-bar');
  process.exit(1);
}

console.log('[verify-apk-deps] OK:', required.join(', '));
