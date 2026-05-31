import { StopMotionProject } from '../models/types';
import type { ExportProgress } from './videoExport';

/** APK: MP4 только через native FFmpegKit (см. AAR). */
export async function exportProjectToMp4Wasm(
  _project: StopMotionProject,
  _onProgress?: ExportProgress,
): Promise<string> {
  throw new Error(
    'MP4: в APK нужен native FFmpeg. Пересоберите build-apk-release.bat после npm install. Или экспортируйте GIF.',
  );
}
