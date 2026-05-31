import * as Sharing from 'expo-sharing';
import { StopMotionProject } from '../models/types';
import { ExportFormat } from '../export/exportTypes';
import { exportProject } from '../export/projectExport';
import { ExportProgress } from '../export/videoExport';
import { saveExportToDevice } from '../utils/mediaSave';

const SHARE_MIME: Record<ExportFormat, string> = {
  mp4: 'video/mp4',
  gif: 'image/gif',
};

export async function exportAndSave(
  project: StopMotionProject,
  format: ExportFormat,
  onProgress?: ExportProgress,
): Promise<string> {
  const path = await exportProject(project, format, onProgress);
  await saveExportToDevice(path, format);
  return path;
}

export async function exportAndShare(
  project: StopMotionProject,
  format: ExportFormat,
  onProgress?: ExportProgress,
): Promise<string> {
  const path = await exportProject(project, format, onProgress);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Обмен файлами недоступен на этом устройстве.');
  }
  await Sharing.shareAsync(path, {
    mimeType: SHARE_MIME[format],
    dialogTitle: `StopKadr — ${project.title}`,
  });
  return path;
}

export async function exportAndSaveVideo(
  project: StopMotionProject,
  onProgress?: ExportProgress,
): Promise<string> {
  return exportAndSave(project, 'mp4', onProgress);
}

export async function exportAndShareVideo(
  project: StopMotionProject,
  onProgress?: ExportProgress,
): Promise<string> {
  return exportAndShare(project, 'mp4', onProgress);
}
