import type { CameraFacing, CameraFlash, CameraRatio } from './cameraTypes';

export type ExportResolution =
  | 'hd720'
  | 'fullHD1080'
  | 'vertical1080x1920'
  | 'square1080'
  | 'originalAspect';

export interface ProjectSettings {
  fps: number;
  onionSkinOpacity: number;
  /** Закреплённый просвет; null = последний кадр в ленте */
  onionSkinFrameId?: string | null;
  captureDelaySeconds: number;
  resolution: ExportResolution;
  showGrid: boolean;
  gridDivisions: number;
  lockFocus: boolean;
  lockExposure: boolean;
  lockWhiteBalance: boolean;
  /** true = непрерывный автофокус; false = фиксация, фокус по долгому нажатию */
  continuousAutofocus: boolean;
  /** Камера */
  cameraFacing: CameraFacing;
  cameraRatio: CameraRatio;
  /** Пустая строка = авто (макс. для ratio) */
  pictureSize: string;
  captureQuality: number;
  zoom: number;
  flash: CameraFlash;
  enableTorch: boolean;
  /** Звук затвора при съёмке (по умолчанию выкл) */
  shutterSoundEnabled: boolean;
  /** iOS: builtInWideAngleCamera; Android: Camera2 physical id. Пусто = авто */
  selectedLens: string;
  /** true = JPEG 100% + кадр с сенсора без уменьшения до размера превью */
  captureMaxResolution: boolean;
  mirrorFrontCamera: boolean;
  /** iOS: съёмка в landscape при заблокированном экране */
  responsiveOrientation: boolean;
  /** Перед удалением кадра — подтверждение (свайп / меню). */
  confirmBeforeFrameDelete: boolean;
}
export interface FrameItem {
  id: string;
  index: number;
  imagePath: string;
  createdAt: string;
  holdFrames: number;
}

export interface StopMotionProject {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettings;
  frames: FrameItem[];
}

export const defaultSettings = (): ProjectSettings => ({
  fps: 12,
  onionSkinOpacity: 0.4,
  onionSkinFrameId: null,
  captureDelaySeconds: 0,
  resolution: 'fullHD1080',
  showGrid: true,
  gridDivisions: 3,
  lockFocus: false,
  lockExposure: false,
  lockWhiteBalance: false,
  continuousAutofocus: true,
  cameraFacing: 'back',
  cameraRatio: '16:9',
  pictureSize: '',
  captureQuality: 1,
  captureMaxResolution: true,
  zoom: 0,
  flash: 'off',
  enableTorch: false,
  shutterSoundEnabled: false,
  selectedLens: '',
  mirrorFrontCamera: true,
  responsiveOrientation: true,
  confirmBeforeFrameDelete: true,
});

/** Старые project.json без полей камеры */
export function mergeProjectSettings(partial?: Partial<ProjectSettings>): ProjectSettings {
  const merged = { ...defaultSettings(), ...partial };
  if (partial?.continuousAutofocus === undefined && partial?.lockFocus !== undefined) {
    merged.continuousAutofocus = !partial.lockFocus;
  }
  if (partial?.shutterSoundEnabled === undefined) {
    merged.shutterSoundEnabled = false;
  }
  if (!Number.isFinite(merged.fps) || merged.fps <= 0) {
    merged.fps = 12;
  }
  if (partial?.confirmBeforeFrameDelete === undefined) {
    merged.confirmBeforeFrameDelete = true;
  }
  if (partial?.captureMaxResolution === undefined) {
    merged.captureMaxResolution = true;
  }
  if (merged.captureMaxResolution && partial?.captureQuality === undefined) {
    merged.captureQuality = 1;
  }
  return merged;
}

/** Сброс просвета, если закреплённый кадр удалён из проекта. */
export function sanitizeProject(project: StopMotionProject): StopMotionProject {
  const settings = mergeProjectSettings(project.settings);
  const pinId = settings.onionSkinFrameId;
  if (pinId && !project.frames.some((f) => f.id === pinId)) {
    settings.onionSkinFrameId = null;
  }
  return { ...project, settings };
}

export function sortFrames(project: StopMotionProject): FrameItem[] {
  return [...project.frames].sort((a, b) => a.index - b.index);
}

export function lastFrame(project: StopMotionProject): FrameItem | undefined {
  const sorted = sortFrames(project);
  return sorted[sorted.length - 1];
}

/** Кадр для onion overlay: пересъёмка → предыдущий; иначе просвет или последний в ленте. */
export function resolveOnionFrame(
  project: StopMotionProject,
  reshootTarget?: FrameItem | null,
): FrameItem | null {
  const frames = sortFrames(project);
  if (reshootTarget) {
    const i = frames.findIndex((f) => f.id === reshootTarget.id);
    return i > 0 ? frames[i - 1]! : null;
  }
  const pinId = project.settings.onionSkinFrameId;
  if (pinId) {
    const pinned = frames.find((f) => f.id === pinId);
    if (pinned) return pinned;
  }
  return frames.at(-1) ?? null;
}
