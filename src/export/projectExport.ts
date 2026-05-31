import { StopMotionProject } from '../models/types';
import { ExportFormat } from './exportTypes';
import { exportProjectToGif } from './gifExport';
import { exportProjectToMp4, ExportProgress } from './videoExport';

export async function exportProject(
  project: StopMotionProject,
  format: ExportFormat,
  onProgress?: ExportProgress,
): Promise<string> {
  if (format === 'gif') return exportProjectToGif(project, onProgress);
  return exportProjectToMp4(project, onProgress);
}
