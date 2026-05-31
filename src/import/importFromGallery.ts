import * as ImagePicker from 'expo-image-picker';
import type { CameraRatio } from '../models/cameraTypes';
import type { StopMotionProject } from '../models/types';
import { normalizeFrameImage } from '../camera/normalizeFrameImage';
import { addFramesFromUris } from '../store/projectStore';

export type ImportProgress = { done: number; total: number };

export async function pickAndImportGalleryFrames(
  project: StopMotionProject,
  cameraRatio: CameraRatio,
  onProgress?: (p: ImportProgress) => void,
): Promise<{ project: StopMotionProject; imported: number }> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Нет доступа к фото. Разрешите в настройках приложения.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    quality: 1,
    orderedSelection: true,
  });

  if (result.canceled || !result.assets?.length) {
    return { project, imported: 0 };
  }

  const assets = result.assets;
  const total = assets.length;
  const normalized: string[] = [];

  for (let i = 0; i < total; i++) {
    onProgress?.({ done: i, total });
    const asset = assets[i]!;
    normalized.push(await normalizeFrameImage(asset.uri, cameraRatio));
  }
  onProgress?.({ done: total, total });

  const updated = await addFramesFromUris(project, normalized);
  return { project: updated, imported: normalized.length };
}
