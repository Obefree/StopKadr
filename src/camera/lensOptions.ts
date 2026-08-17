import { Platform } from 'react-native';
import { getBackPhysicalLenses, type PhysicalLens } from 'stopkadr-lenses';
import { lensLabel } from '../models/cameraTypes';

export type LensOption = {
  id: string;
  label: string;
  /** Android: zoom 0…1 для CameraX. iOS: не используется (selectedLens). */
  zoomHint?: number;
};

/** Задние объективы: Camera2 на Android, expo lenses на iOS. */
export async function loadBackLensOptions(
  iosLensIds: string[],
): Promise<LensOption[]> {
  if (Platform.OS === 'android') {
    const physical = await getBackPhysicalLenses();
    if (physical.length > 0) {
      return physical.map((l: PhysicalLens) => ({
        id: l.id,
        label: l.label,
        zoomHint: l.zoomHint,
      }));
    }
    return [{ id: '', label: 'Основная (авто)' }];
  }

  return iosLensIds.map((id) => ({
    id,
    label: lensLabel(id),
  }));
}

export function lensZoomForSelection(
  options: LensOption[],
  selectedLens: string,
): number | undefined {
  if (!selectedLens) return undefined;
  const hit = options.find((o) => o.id === selectedLens);
  return hit?.zoomHint;
}
