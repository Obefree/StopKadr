import * as FileSystem from 'expo-file-system/legacy';
import { NativeModules } from 'react-native';
import { expandedFrameUris } from '../store/projectStore';
import { ExportResolution, StopMotionProject } from '../models/types';
import { ensureFileUri, pathForFfmpeg } from '../utils/paths';
import { isExpoGo } from '../utils/runtime';
import type { ExportFormat } from './exportTypes';

const RESOLUTION_MAP: Record<ExportResolution, { w: number; h: number } | null> = {
  hd720: { w: 1280, h: 720 },
  fullHD1080: { w: 1920, h: 1080 },
  vertical1080x1920: { w: 1080, h: 1920 },
  square1080: { w: 1080, h: 1080 },
  originalAspect: null,
};

export type ExportProgress = (p: number) => void;

export function hasNativeFfmpeg(): boolean {
  return Boolean(NativeModules.FFmpegKitReactNativeModule);
}

export async function isMp4ExportAvailable(): Promise<boolean> {
  if (hasNativeFfmpeg()) return true;
  return true;
}

export async function isGifExportAvailable(): Promise<boolean> {
  return true;
}

export function exportUnavailableMessage(format: ExportFormat): string {
  if (format === 'gif') {
    return 'Экспорт GIF недоступен.';
  }
  if (isExpoGo()) {
    return (
      'MP4 в Expo Go: нужен интернет при первом экспорте (загрузка FFmpeg ~25 МБ).\n\n' +
      'Без сети — экспортируйте GIF или ZIP кадров.\n' +
      'В APK MP4 быстрее (встроенный FFmpeg).'
    );
  }
  if (!hasNativeFfmpeg()) {
    return (
      'MP4: встроенный FFmpeg не найден — будет использован сетевой режим (как в Expo Go).\n' +
      'Пересоберите APK через build-apk-release.bat для быстрого экспорта.'
    );
  }
  return 'Экспорт MP4 недоступен.';
}

export async function getExportBlockReason(format: ExportFormat): Promise<string | null> {
  if (format === 'gif') {
    return (await isGifExportAvailable()) ? null : exportUnavailableMessage('gif');
  }
  return (await isMp4ExportAvailable()) ? null : exportUnavailableMessage('mp4');
}

async function exportProjectToMp4Native(
  project: StopMotionProject,
  onProgress?: ExportProgress,
): Promise<string> {
  let FFmpegKit: typeof import('ffmpeg-kit-react-native').FFmpegKit;
  let ReturnCode: typeof import('ffmpeg-kit-react-native').ReturnCode;
  const mod = await import('ffmpeg-kit-react-native');
  FFmpegKit = mod.FFmpegKit;
  ReturnCode = mod.ReturnCode;

  const frames = expandedFrameUris(project);
  if (frames.length === 0) throw new Error('Нет кадров для экспорта.');

  const cache = FileSystem.cacheDirectory;
  if (!cache) throw new Error('Cache directory unavailable');

  const workDir = `${cache}stopkadr-export-${project.id}/`;
  await FileSystem.deleteAsync(workDir, { idempotent: true });
  await FileSystem.makeDirectoryAsync(workDir, { intermediates: true });

  for (let i = 0; i < frames.length; i++) {
    const dest = `${workDir}${String(i + 1).padStart(6, '0')}.jpg`;
    await FileSystem.copyAsync({ from: ensureFileUri(frames[i]), to: dest });
    onProgress?.(((i + 1) / frames.length) * 0.5);
  }

  const fps = Math.max(1, project.settings.fps);
  const outPath = `${workDir}export.mp4`;
  const size = RESOLUTION_MAP[project.settings.resolution];
  const vfScale = size
    ? `scale=${size.w}:${size.h}:force_original_aspect_ratio=decrease,pad=${size.w}:${size.h}:(ow-iw)/2:(oh-ih)/2`
    : 'scale=1920:-2';

  const inputPattern = `${pathForFfmpeg(workDir)}%06d.jpg`;
  const outputFile = pathForFfmpeg(outPath);
  const cmd = `-y -framerate ${fps} -i "${inputPattern}" -vf "${vfScale},format=yuv420p" -c:v libx264 -pix_fmt yuv420p "${outputFile}"`;

  onProgress?.(0.6);
  const session = await FFmpegKit.execute(cmd);
  onProgress?.(0.95);

  if (!ReturnCode.isSuccess(await session.getReturnCode())) {
    const logs = await session.getAllLogsAsString();
    throw new Error(logs?.slice(-400) || 'FFmpeg export failed');
  }

  const info = await FileSystem.getInfoAsync(outPath);
  if (!info.exists) throw new Error('Export file missing');
  onProgress?.(1);
  return outPath;
}

/** MP4: native FFmpeg в APK, wasm в Expo Go / без native. */
export async function exportProjectToMp4(
  project: StopMotionProject,
  onProgress?: ExportProgress,
): Promise<string> {
  const block = await getExportBlockReason('mp4');
  if (block) throw new Error(block);

  if (hasNativeFfmpeg()) {
    return exportProjectToMp4Native(project, onProgress);
  }
  const { exportProjectToMp4Wasm } = await import('./mp4WasmExport');
  return exportProjectToMp4Wasm(project, onProgress);
}

/** @deprecated */
export const isVideoExportAvailable = isMp4ExportAvailable;
/** @deprecated */
export const getVideoExportBlockReason = () => getExportBlockReason('mp4');
