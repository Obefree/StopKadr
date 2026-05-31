import * as FileSystem from 'expo-file-system/legacy';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { expandedFrameUris } from '../store/projectStore';
import { ExportResolution, StopMotionProject } from '../models/types';
import { ensureFileUri } from '../utils/paths';
import type { ExportProgress } from './videoExport';

const RESOLUTION_MAP: Record<ExportResolution, { w: number; h: number } | null> = {
  hd720: { w: 1280, h: 720 },
  fullHD1080: { w: 1920, h: 1080 },
  vertical1080x1920: { w: 1080, h: 1920 },
  square1080: { w: 1080, h: 1080 },
  originalAspect: null,
};

let wasmLoad: Promise<FFmpeg> | null = null;

async function getWasmFfmpeg(): Promise<FFmpeg> {
  if (!wasmLoad) {
    wasmLoad = (async () => {
      const ffmpeg = new FFmpeg();
      const base = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
      await ffmpeg.load({
        coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      return ffmpeg;
    })();
  }
  return wasmLoad;
}

/** MP4 через ffmpeg.wasm — для Expo Go (нужен интернет при первом экспорте). */
export async function exportProjectToMp4Wasm(
  project: StopMotionProject,
  onProgress?: ExportProgress,
): Promise<string> {
  const frames = expandedFrameUris(project);
  if (frames.length === 0) throw new Error('Нет кадров для экспорта.');

  const cache = FileSystem.cacheDirectory;
  if (!cache) throw new Error('Cache directory unavailable');

  onProgress?.(0.05);
  const ffmpeg = await getWasmFfmpeg();
  onProgress?.(0.1);

  for (let i = 0; i < frames.length; i++) {
    const name = `f${String(i + 1).padStart(6, '0')}.jpg`;
    const data = await fetchFile(ensureFileUri(frames[i]));
    await ffmpeg.writeFile(name, data);
    onProgress?.(0.1 + ((i + 1) / frames.length) * 0.45);
  }

  const fps = Math.max(1, project.settings.fps);
  const size = RESOLUTION_MAP[project.settings.resolution];
  const vfScale = size
    ? `scale=${size.w}:${size.h}:force_original_aspect_ratio=decrease,pad=${size.w}:${size.h}:(ow-iw)/2:(oh-ih)/2`
    : 'scale=1920:-2';

  onProgress?.(0.6);
  await ffmpeg.exec([
    '-y',
    '-framerate',
    String(fps),
    '-i',
    'f%06d.jpg',
    '-vf',
    `${vfScale},format=yuv420p`,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    'out.mp4',
  ]);
  onProgress?.(0.9);

  const out = await ffmpeg.readFile('out.mp4');
  const outPath = `${cache}stopkadr-export-${project.id}.mp4`;
  const bytes = out instanceof Uint8Array ? out : new TextEncoder().encode(out as string);
  await FileSystem.writeAsStringAsync(outPath, uint8ToBase64(bytes), {
    encoding: FileSystem.EncodingType.Base64,
  });

  for (let i = 0; i < frames.length; i++) {
    try {
      await ffmpeg.deleteFile(`f${String(i + 1).padStart(6, '0')}.jpg`);
    } catch {
      /* ignore */
    }
  }
  try {
    await ffmpeg.deleteFile('out.mp4');
  } catch {
    /* ignore */
  }

  onProgress?.(1);
  return outPath;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000;
  let s = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return globalThis.btoa(s);
}
