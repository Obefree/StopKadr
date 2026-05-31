import { Image } from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import type { CameraRatio } from '../models/cameraTypes';
import { ratioAspect } from '../models/cameraTypes';
import { coverCropRect } from './coverCrop';

const MAX_LONG_EDGE = 1920;

function getImageSize(uri: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (w, h) => resolve({ w, h }), reject);
  });
}

/** Подгонка фото из галереи под формат кадра (cover-crop, без эвристического поворота). */
export async function normalizeFrameImage(uri: string, ratio: CameraRatio): Promise<string> {
  const aspect = ratioAspect(ratio);
  let { w, h } = await getImageSize(uri);
  const ops: ImageManipulator.Action[] = [];

  if (Math.abs(w / h - aspect) >= 0.02) {
    const crop = coverCropRect(w, h, aspect);
    ops.push({ crop });
    w = crop.width;
    h = crop.height;
  }

  const long = Math.max(w, h);
  if (long > MAX_LONG_EDGE) {
    if (w >= h) ops.push({ resize: { width: MAX_LONG_EDGE } });
    else ops.push({ resize: { height: MAX_LONG_EDGE } });
  }

  if (ops.length === 0) return uri;

  const out = await ImageManipulator.manipulateAsync(uri, ops, {
    compress: 0.92,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return out.uri;
}
