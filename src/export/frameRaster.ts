import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import jpeg from 'jpeg-js';
import { ExportResolution } from '../models/types';
import { ensureFileUri } from '../utils/paths';

const RESOLUTION_MAP: Record<ExportResolution, { w: number; h: number } | null> = {
  hd720: { w: 1280, h: 720 },
  fullHD1080: { w: 1920, h: 1080 },
  vertical1080x1920: { w: 1080, h: 1920 },
  square1080: { w: 1080, h: 1080 },
  originalAspect: null,
};

export type RgbaFrame = { data: Uint8Array; width: number; height: number };

function base64ToBytes(b64: string): Uint8Array {
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Подготовка кадра: resize + JPEG decode → RGBA. */
export async function loadFrameRgba(
  uri: string,
  resolution: ExportResolution,
  fixedSize?: { width: number; height: number },
  maxLongEdge = 720,
): Promise<RgbaFrame> {
  const size = RESOLUTION_MAP[resolution];
  const actions: ImageManipulator.Action[] = [];

  if (fixedSize) {
    actions.push({ resize: { width: fixedSize.width, height: fixedSize.height } });
  } else if (size) {
    actions.push({ resize: { width: size.w, height: size.h } });
  } else {
    actions.push({ resize: { width: maxLongEdge } });
  }

  const manipulated = await ImageManipulator.manipulateAsync(
    ensureFileUri(uri),
    actions,
    { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG },
  );

  const b64 = await FileSystem.readAsStringAsync(manipulated.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const decoded = jpeg.decode(base64ToBytes(b64), { useTArray: true });
  return { data: decoded.data, width: decoded.width, height: decoded.height };
}
