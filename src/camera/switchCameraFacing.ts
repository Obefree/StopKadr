import type { CameraFacing } from '../models/cameraTypes';
import type { ProjectSettings, StopMotionProject } from '../models/types';
import { mergeProjectSettings } from '../models/types';

/** Смена front/back: сброс selectedLens (на iOS ID объектива привязан к стороне). */
export function patchCameraFacing(
  settings: ProjectSettings,
  facing: CameraFacing,
): ProjectSettings {
  const next: Partial<ProjectSettings> = { cameraFacing: facing };
  if (settings.cameraFacing !== facing) {
    next.selectedLens = '';
    if (facing === 'back') {
      next.zoom = 0;
    }
  }
  return mergeProjectSettings({ ...settings, ...next });
}

export function projectWithCameraFacing(
  project: StopMotionProject,
  facing: CameraFacing,
): StopMotionProject {
  return { ...project, settings: patchCameraFacing(project.settings, facing) };
}

export function projectWithFlippedCamera(project: StopMotionProject): StopMotionProject {
  const facing: CameraFacing = project.settings.cameraFacing === 'back' ? 'front' : 'back';
  return projectWithCameraFacing(project, facing);
}
