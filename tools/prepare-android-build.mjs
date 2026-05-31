#!/usr/bin/env node
/**
 * Stop Gradle daemons and clear Android transform caches under node_modules.
 * Windows: mergeDexRelease often fails with "Unable to delete directory .transforms".
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const gradlew = join(root, 'android', 'gradlew.bat');

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function stopGradle() {
  if (!existsSync(gradlew)) {
    console.log('[prepare] android/ not found, skip gradlew --stop');
    return;
  }
  console.log('[prepare] gradlew --stop');
  spawnSync(gradlew, ['--stop'], {
    cwd: join(root, 'android'),
    stdio: 'inherit',
    shell: true,
  });
  sleep(2500);
}

function removeBuildDir(buildDir) {
  try {
    rmSync(buildDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    console.log('[prepare] removed', buildDir);
    return true;
  } catch (e) {
    console.warn('[prepare] could not remove', buildDir, '-', e?.code ?? e?.message);
    return false;
  }
}

/** For each package under node_modules, drop <pkg>/android/build if present. */
function clearNodeModulesAndroidBuild() {
  const nm = join(root, 'node_modules');
  if (!existsSync(nm)) return;

  let removed = 0;
  const scanPackage = (pkgDir) => {
    const buildDir = join(pkgDir, 'android', 'build');
    if (existsSync(buildDir) && removeBuildDir(buildDir)) removed++;
  };

  for (const ent of readdirSync(nm, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const p = join(nm, ent.name);
    if (ent.name.startsWith('@')) {
      for (const sub of readdirSync(p, { withFileTypes: true })) {
        if (sub.isDirectory()) scanPackage(join(p, sub.name));
      }
    } else {
      scanPackage(p);
    }
  }

  console.log(`[prepare] cleared ${removed} android/build folder(s) in node_modules`);

  const appBuild = join(root, 'android', 'app', 'build');
  if (existsSync(appBuild) && removeBuildDir(appBuild)) {
    console.log('[prepare] cleared android/app/build');
  }
}

stopGradle();
clearNodeModulesAndroidBuild();
