import * as FileSystem from 'expo-file-system/legacy';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { expandedFrameUris } from '../store/projectStore';
import { StopMotionProject } from '../models/types';
import { loadFrameRgba } from './frameRaster';
import type { ExportProgress } from './videoExport';

/** GIF из кадров — чистый JS, работает в Expo Go и APK. */
export async function exportProjectToGif(
  project: StopMotionProject,
  onProgress?: ExportProgress,
): Promise<string> {
  const frames = expandedFrameUris(project);
  if (frames.length === 0) throw new Error('Нет кадров для экспорта.');

  const cache = FileSystem.cacheDirectory;
  if (!cache) throw new Error('Cache directory unavailable');

  const fps = Math.max(1, project.settings.fps);
  const delayCs = Math.max(1, Math.round(100 / fps));

  const first = await loadFrameRgba(frames[0], project.settings.resolution);
  const { width, height } = first;
  const gif = GIFEncoder();

  const writeOne = (rgba: Uint8Array) => {
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, width, height, { palette, delay: delayCs });
  };

  writeOne(first.data);
  onProgress?.(1 / frames.length);

  const fixed = { width, height };
  for (let i = 1; i < frames.length; i++) {
    const { data } = await loadFrameRgba(frames[i], project.settings.resolution, fixed);
    writeOne(data);
    onProgress?.((i + 1) / frames.length);
  }

  gif.finish();
  const bytes = gif.bytes();
  const outPath = `${cache}stopkadr-${project.id}-${Date.now()}.gif`;
  const b64 = uint8ToBase64(bytes);
  await FileSystem.writeAsStringAsync(outPath, b64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  onProgress?.(1);
  return outPath;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000;
  let s = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    const sub = bytes.subarray(i, i + chunk);
    s += String.fromCharCode(...sub);
  }
  return globalThis.btoa(s);
}
