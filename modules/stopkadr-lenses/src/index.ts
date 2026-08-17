import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export type PhysicalLens = {
  id: string;
  label: string;
  focalLengthMm: number;
  /** 0…1 — подсказка для expo-camera zoom (переключение физ. камеры в CameraX). */
  zoomHint: number;
};

type NativeStopkadrLenses = {
  getBackPhysicalLenses: () => Promise<PhysicalLens[]>;
};

const Native = Platform.OS === 'android'
  ? requireNativeModule<NativeStopkadrLenses>('StopkadrLenses')
  : null;

/** Список задних физических камер (Camera2). На iOS — пустой, используйте expo-camera lenses. */
export async function getBackPhysicalLenses(): Promise<PhysicalLens[]> {
  if (!Native?.getBackPhysicalLenses) return [];
  try {
    return await Native.getBackPhysicalLenses();
  } catch {
    return [];
  }
}
