import React, { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { CameraView } from 'expo-camera';
import type { FocusMode } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import type { CameraRatio, CameraFlash, CameraFacing } from '../models/cameraTypes';
import { ratioAspect } from '../models/cameraTypes';
import { coverCropRect } from './coverCrop';
import { GridOverlay } from '../components/GridOverlay';
import { OnionSkinOverlay } from '../components/OnionSkinOverlay';
import { CameraGestureOverlay } from '../components/CameraGestureOverlay';

export const CAMERA_BUILD = 'pro-cam-0.7.0';

type CameraRef = React.ElementRef<typeof CameraView> | null;
type Px = { w: number; h: number };

export type EditorCameraHandle = {
  takeFrame: (quality: number, maxSensorResolution: boolean) => Promise<string>;
  getCamera: () => CameraRef;
};

type Props = {
  active: boolean;
  ratio: CameraRatio;
  facing: CameraFacing;
  mirror: boolean;
  zoom: number;
  flash: CameraFlash;
  enableTorch: boolean;
  autofocus: FocusMode;
  shutterSoundEnabled: boolean;
  onionUri: string | null;
  onionOpacity: number;
  showOnion: boolean;
  showGrid: boolean;
  gridDivisions: number;
  onCameraReady: () => void;
  onMountError: (event: { message: string }) => void;
  onZoomChange: (z: number) => void;
  onZoomCommit: (z: number) => void;
  onFocusAt: (x: number, y: number) => void;
  onAvailableLenses?: (lenses: string[]) => void;
  pictureSize?: string;
  selectedLens?: string;
};

/**
 * Android: ratio не задаём — CameraX FILL (без доп. scale, иначе зум ≠ снимок).
 * Снимок: cover-crop + resize в пиксели рамки = то же, что onion cover поверх превью.
 */
export const EditorCamera = forwardRef<EditorCameraHandle, Props>(function EditorCamera(
  props,
  ref,
) {
  const {
    active,
    ratio,
    facing,
    mirror,
    zoom,
    flash,
    enableTorch,
    autofocus,
    shutterSoundEnabled,
    onionUri,
    onionOpacity,
    showOnion,
    showGrid,
    gridDivisions,
    onCameraReady,
    onMountError,
    onZoomChange,
    onZoomCommit,
    onFocusAt,
    onAvailableLenses,
    pictureSize,
    selectedLens,
  } = props;

  const lensKey = selectedLens?.trim() || 'auto';

  const cameraRef = useRef<CameraRef>(null);
  const shootPx = useRef<Px>({ w: 0, h: 0 });
  const lastFramePx = useRef<Px>({ w: 0, h: 0 });
  const [box, setBox] = useState<Px>({ w: 0, h: 0 });
  const isAndroid = Platform.OS === 'android';

  const frame = useMemo(() => fitShootArea(box.w, box.h, ratio), [box.w, box.h, ratio]);
  if (frame.w > 1 && frame.h > 1) lastFramePx.current = frame;
  const displayFrame =
    frame.w > 1 && frame.h > 1 ? frame : lastFramePx.current;
  const ready = displayFrame.w > 1 && displayFrame.h > 1;

  useImperativeHandle(ref, () => ({
    takeFrame: async (quality, maxSensorResolution) => {
      const cam = cameraRef.current;
      if (!cam?.takePictureAsync) throw new Error('Камера не готова');
      const jpegQ = maxSensorResolution
        ? 1
        : Math.min(1, Math.max(0.5, quality));
      const photo = await cam.takePictureAsync({
        quality: jpegQ,
        skipProcessing: false,
        exif: false,
        shutterSound: shutterSoundEnabled === true,
      });
      if (!photo?.uri) throw new Error('Нет файла с камеры');
      const { w: pw, h: ph } = await photoPixelSize(
        photo.uri,
        photo.width ?? 0,
        photo.height ?? 0,
      );
      if (pw < 2 || ph < 2) return photo.uri;
      const frameAspect = ratioAspect(ratio);
      if (maxSensorResolution) {
        return cropPhotoToFrameAspect(photo.uri, pw, ph, frameAspect);
      }
      const { w: fw, h: fh } = shootPx.current;
      if (fw < 2 || fh < 2) {
        return cropPhotoToFrameAspect(photo.uri, pw, ph, frameAspect);
      }
      return cropPhotoToFramePixels(photo.uri, pw, ph, fw, fh);
    },
    getCamera: () => cameraRef.current,
  }));

  const tag = isAndroid
    ? `${ratio} · fill · ${CAMERA_BUILD}`
    : `${ratio} · ${CAMERA_BUILD}`;

  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((b) => (b.w === width && b.h === height ? b : { w: width, h: height }));
      }}
    >
      <View
        style={[
          styles.shootFrame,
          ready && { width: displayFrame.w, height: displayFrame.h },
        ]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          shootPx.current = { w: width, h: height };
        }}
      >
        {ready ? (
          <View style={styles.previewClip}>
            <CameraView
              key={`${facing}-${lensKey}-${isAndroid ? 'fill' : ratio}`}
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              active={active}
              mode="picture"
              facing={facing}
              mirror={mirror}
              zoom={zoom}
              autofocus={autofocus}
              flash={flash}
              enableTorch={enableTorch}
              ratio={isAndroid ? undefined : ratio}
              animateShutter={shutterSoundEnabled === true}
              pictureSize={pictureSize}
              selectedLens={selectedLens}
              responsiveOrientationWhenOrientationLocked
              onCameraReady={onCameraReady}
              onMountError={onMountError}
              onAvailableLensesChanged={({ lenses }) => onAvailableLenses?.(lenses)}
            />
          </View>
        ) : null}

        <OnionSkinOverlay
          uri={onionUri ?? ''}
          opacity={onionOpacity}
          mirror={mirror}
          visible={showOnion && Boolean(onionUri)}
        />

        {showGrid ? <GridOverlay divisions={gridDivisions} /> : null}

        <CameraGestureOverlay
          zoom={zoom}
          onZoomChange={onZoomChange}
          onZoomCommit={onZoomCommit}
          onFocusAt={onFocusAt}
        />

        <Text style={styles.tag} pointerEvents="none">
          {tag}
        </Text>
      </View>
    </View>
  );
});

function fitShootArea(boxW: number, boxH: number, ratio: CameraRatio): Px {
  const aspect = ratioAspect(ratio);
  if (boxW <= 0 || boxH <= 0) return { w: 0, h: 0 };
  if (boxW / boxH > aspect) {
    const h = boxH;
    return { w: h * aspect, h };
  }
  return { w: boxW, h: boxW / aspect };
}

/** Размеры после takePictureAsync; при 0 — читаем реальные пиксели файла. */
async function photoPixelSize(uri: string, pw: number, ph: number): Promise<Px> {
  if (pw >= 2 && ph >= 2) return { w: pw, h: ph };
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (w, h) => resolve({ w, h }),
      (e) => reject(e),
    );
  });
}

async function cropPhotoToFrameAspect(
  uri: string,
  photoW: number,
  photoH: number,
  frameAspect: number,
): Promise<string> {
  const actual = photoW / photoH;
  if (Math.abs(actual - frameAspect) < 0.02) return uri;
  return bakeOps(uri, [{ crop: coverCropRect(photoW, photoH, frameAspect) }]);
}

/** Cover как FILL превью + resize в пиксели рамки — onion совпадает с объективом. */
async function bakeOps(uri: string, ops: ImageManipulator.Action[]): Promise<string> {
  const out = await ImageManipulator.manipulateAsync(uri, ops, {
    compress: 0.92,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return out.uri;
}

async function cropPhotoToFramePixels(
  uri: string,
  photoW: number,
  photoH: number,
  frameW: number,
  frameH: number,
): Promise<string> {
  const frameAspect = frameW / frameH;
  const fw = Math.round(frameW);
  const fh = Math.round(frameH);
  const ops: ImageManipulator.Action[] = [];
  const actual = photoW / photoH;
  if (Math.abs(actual - frameAspect) >= 0.02) {
    ops.push({ crop: coverCropRect(photoW, photoH, frameAspect) });
  }
  ops.push({ resize: { width: fw, height: fh } });
  return bakeOps(uri, ops);
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  shootFrame: {
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#ffeb3b',
    backgroundColor: '#000',
  },
  previewClip: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  tag: {
    position: 'absolute',
    bottom: 8,
    left: 12,
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '600',
  },
});
