import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../navigation/types';
import { FrameItem, lastFrame, resolveOnionFrame, sortFrames } from '../models/types';
import {
  addFrame,
  deleteFrame,
  deleteLastFrame,
  duplicateFrameAfter,
  frameUri,
  loadProject,
  replaceFrame,
  saveProject,
} from '../store/projectStore';
import { Timeline } from '../components/Timeline';
import { projectDurationSec } from '../utils/timelineLayout';
import { CameraSettingsModal } from '../components/CameraSettingsModal';
import { CAMERA_BUILD, EditorCamera, type EditorCameraHandle } from '../camera/EditorCamera';
import { ThumbSlider } from '../components/ThumbSlider';
import { StepperControl } from '../components/StepperControl';
import type { FocusMode } from 'expo-camera';
import { ExportFormat, EXPORT_FORMAT_LABELS } from '../export/exportTypes';
import { getExportBlockReason } from '../export/videoExport';
import { exportAndSave } from '../sync/saveExport';
import { ExportSheet } from '../components/ExportSheet';
import { FrameActionsSheet } from '../components/FrameActionsSheet';
import { FrameScrubOverlay } from '../components/FrameScrubOverlay';
import { SyncSheet } from '../components/SyncSheet';
import { pickAndImportGalleryFrames } from '../import/importFromGallery';

type Props = NativeStackScreenProps<RootStackParamList, 'Editor'>;

export default function EditorScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const editorCameraRef = useRef<EditorCameraHandle>(null);
  const [lenses, setLenses] = useState<string[]>([]);
  const [pictureSizes, setPictureSizes] = useState<string[]>([]);
  const iosCapsLoading = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [project, setProject] = useState<Awaited<ReturnType<typeof loadProject>>>(null);
  const [capturing, setCapturing] = useState(false);
  const [reshootFrameId, setReshootFrameId] = useState<string | null>(null);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportFormat, setExportFormat] = useState<ExportFormat | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [frameMenuFrame, setFrameMenuFrame] = useState<FrameItem | null>(null);
  const [frameMenuDeleteConfirm, setFrameMenuDeleteConfirm] = useState(false);
  const [timelineScale, setTimelineScale] = useState(1);
  const [liveZoom, setLiveZoom] = useState(0);
  const [focusPulse, setFocusPulse] = useState(false);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleFocusAt = useCallback(() => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
    setFocusPulse(true);
    focusTimer.current = setTimeout(() => setFocusPulse(false), 700);
  }, []);

  const refresh = useCallback(async () => {
    const p = await loadProject(projectId);
    setProject(p);
  }, [projectId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', refresh);
    return unsub;
  }, [navigation, refresh]);

  useEffect(() => {
    activateKeepAwakeAsync('stopkadr-editor').catch(() => {});
    if (__DEV__) console.log('[StopKadr] camera build:', CAMERA_BUILD);
    return () => {
      deactivateKeepAwake('stopkadr-editor');
    };
  }, []);

  useEffect(() => {
    if (project) setLiveZoom(project.settings.zoom);
  }, [project?.settings.zoom]);

  useEffect(() => {
    if (!project) return;
    const sorted = sortFrames(project);
    if (sorted.length === 0) {
      setSelectedFrameId(null);
      return;
    }
    setSelectedFrameId((id) =>
      id && sorted.some((f) => f.id === id) ? id : sorted.at(-1)!.id,
    );
  }, [project?.id, project?.updatedAt]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => setSyncOpen(true)} hitSlop={12} style={{ marginRight: 8 }}>
          <Text style={{ color: '#ffeb3b', fontWeight: '600' }}>Сохранить</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  const onCameraReady = useCallback(async () => {
    if (Platform.OS !== 'ios' || iosCapsLoading.current) return;
    const camera = editorCameraRef.current?.getCamera();
    if (!camera) return;
    iosCapsLoading.current = true;
    try {
      try {
        const sizes = await camera.getAvailablePictureSizesAsync();
        setPictureSizes(
          sizes.sort((a, b) => {
            const pa = parsePictureSize(a);
            const pb = parsePictureSize(b);
            return pb.w * pb.h - pa.w * pa.h;
          }),
        );
      } catch {
        setPictureSizes([]);
      }
      try {
        setLenses(await camera.getAvailableLensesAsync());
      } catch {
        setLenses([]);
      }
    } finally {
      iosCapsLoading.current = false;
    }
  }, []);

  const onMountError = useCallback((event: { message: string }) => {
    const hint =
      Platform.OS === 'android'
        ? '\n\nЗакройте другие приложения с камерой или перезапустите Expo Go.'
        : '';
    Alert.alert('Камера', (event.message || 'Не удалось запустить камеру') + hint);
  }, []);

  const cameraActive =
    isFocused && Boolean(permission?.granted) && !settingsOpen && !syncOpen;

  if (!permission) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#ffeb3b" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centered}>
        <Text style={styles.permissionText}>Нужен доступ к камере</Text>
        <Pressable style={styles.permissionBtn} onPress={requestPermission}>
          <Text style={styles.permissionBtnText}>Разрешить</Text>
        </Pressable>
        {Platform.OS === 'android' && !permission.canAskAgain ? (
          <Text style={styles.permissionHint}>Настройки → Приложения → StopKadr → Разрешения</Text>
        ) : null}
      </View>
    );
  }

  if (!project) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#ffeb3b" />
      </View>
    );
  }

  const s = project.settings;
  const frames = sortFrames(project);
  const lf = lastFrame(project);
  const reshootTarget = reshootFrameId
    ? (frames.find((f) => f.id === reshootFrameId) ?? null)
    : null;
  const onionFrame = resolveOnionFrame(project, reshootTarget);
  const onionUri = onionFrame ? frameUri(project.id, onionFrame.imagePath) : null;
  const pinnedOnionFrame = s.onionSkinFrameId
    ? frames.find((f) => f.id === s.onionSkinFrameId)
    : null;

  const persistSettings = async (next: typeof project) => {
    const saved = await saveProject(next);
    setProject(saved);
  };

  const capture = async () => {
    if (capturing || !cameraActive) return;
    setCapturing(true);
    try {
      if (s.captureDelaySeconds > 0) {
        await new Promise((r) => setTimeout(r, s.captureDelaySeconds * 1000));
      }
      const uri = await editorCameraRef.current?.takeFrame(s.captureQuality);
      if (!uri) {
        throw new Error('Камера не готова — подождите превью');
      }
      let updated = project;
      if (reshootTarget) {
        updated = await replaceFrame(project, reshootTarget, uri);
        setReshootFrameId(null);
      } else {
        updated = await addFrame(project, uri);
        const newest = sortFrames(updated).at(-1);
        if (newest) setSelectedFrameId(newest.id);
      }
      setProject(updated);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Съёмка не удалась';
      Alert.alert('Ошибка съёмки', msg);
    } finally {
      setCapturing(false);
    }
  };

  const onImportGallery = async () => {
    if (importing || capturing) return;
    setImporting(true);
    setImportProgress(null);
    try {
      const { project: updated, imported } = await pickAndImportGalleryFrames(
        project,
        s.cameraRatio,
        setImportProgress,
      );
      if (imported > 0) {
        setProject(updated);
        const newest = sortFrames(updated).at(-1);
        if (newest) setSelectedFrameId(newest.id);
        Alert.alert('Импорт', `Добавлено кадров: ${imported}`);
      }
    } catch (e) {
      Alert.alert('Импорт', e instanceof Error ? e.message : 'Не удалось импортировать');
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const runExport = async (format: ExportFormat) => {
    const block = await getExportBlockReason(format);
    if (block) {
      Alert.alert(EXPORT_FORMAT_LABELS[format], block);
      return;
    }
    setExportFormat(format);
    setExporting(true);
    setExportProgress(0);
    try {
      await exportAndSave(project, format, setExportProgress);
      setExportOpen(false);
    } catch (e) {
      Alert.alert(EXPORT_FORMAT_LABELS[format], e instanceof Error ? e.message : 'Не удалось сохранить');
    } finally {
      setExporting(false);
      setExportFormat(null);
    }
  };

  const selected = frames.find((f) => f.id === selectedFrameId);
  const selectedIdx = selected ? frames.findIndex((f) => f.id === selected.id) : -1;
  const reviewing = Boolean(selected && !capturing && !reshootTarget);

  const stepSelectedFrame = (delta: -1 | 1) => {
    if (frames.length === 0) return;
    const cur = selectedFrameId
      ? frames.findIndex((f) => f.id === selectedFrameId)
      : frames.length - 1;
    const next = Math.min(frames.length - 1, Math.max(0, cur + delta));
    setSelectedFrameId(frames[next]!.id);
  };

  const startReshoot = (frameId?: string) => {
    const id = frameId ?? selectedFrameId ?? frames.at(-1)?.id;
    if (!id) return;
    setReshootFrameId(id);
    setSelectedFrameId(id);
  };

  const performDeleteFrame = async (frame: FrameItem) => {
    const updated = await deleteFrame(project, frame);
    setProject(updated);
    if (selectedFrameId === frame.id) setSelectedFrameId(null);
    if (reshootFrameId === frame.id) setReshootFrameId(null);
    if (s.onionSkinFrameId === frame.id) {
      setProject(
        await saveProject({
          ...updated,
          settings: { ...updated.settings, onionSkinFrameId: null },
        }),
      );
    }
  };

  const openFrameMenu = (frame: FrameItem, deleteConfirm = false) => {
    setSelectedFrameId(frame.id);
    setFrameMenuFrame(frame);
    setFrameMenuDeleteConfirm(deleteConfirm);
  };

  const duplicateFrameFrom = async (frame: (typeof frames)[0]) => {
    try {
      const updated = await duplicateFrameAfter(project, frame);
      setProject(updated);
      const next = sortFrames(updated).find((f) => f.index === frame.index + 1);
      if (next) setSelectedFrameId(next.id);
    } catch (e) {
      Alert.alert('Дублировать', e instanceof Error ? e.message : 'Не удалось');
    }
  };

  const setOnionFromFrame = (frame: (typeof frames)[0]) => {
    persistSettings({
      ...project,
      settings: { ...s, onionSkinFrameId: frame.id },
    });
  };

  const clearOnionSkin = () => {
    if (!s.onionSkinFrameId) return;
    persistSettings({
      ...project,
      settings: { ...s, onionSkinFrameId: null },
    });
  };

  const onFrameLongPress = (frame: FrameItem) => {
    openFrameMenu(frame, false);
  };

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);
  const mirror = s.cameraFacing === 'front' && s.mirrorFrontCamera;

  const autofocus: FocusMode = focusPulse
    ? 'on'
    : s.continuousAutofocus
      ? 'off'
      : 'on';

  const commitZoom = (z: number) => {
    setLiveZoom(z);
    persistSettings({ ...project, settings: { ...s, zoom: z } });
  };

  const setZoomLocal = (z: number) => setLiveZoom(z);

  return (
    <View style={styles.root}>
      <View style={styles.cameraWrap}>
        <EditorCamera
          ref={editorCameraRef}
          active={cameraActive && !reviewing}
          ratio={s.cameraRatio}
          facing={s.cameraFacing}
          mirror={mirror}
          zoom={liveZoom}
          flash={s.flash}
          enableTorch={s.enableTorch}
          autofocus={autofocus}
          shutterSoundEnabled={s.shutterSoundEnabled === true}
          onionUri={onionUri}
          onionOpacity={s.onionSkinOpacity}
          showOnion={!capturing && Boolean(onionUri)}
          showGrid={s.showGrid}
          gridDivisions={s.gridDivisions}
          onCameraReady={onCameraReady}
          onMountError={onMountError}
          onZoomChange={setZoomLocal}
          onZoomCommit={commitZoom}
          onFocusAt={handleFocusAt}
          pictureSize={Platform.OS === 'ios' ? s.pictureSize || undefined : undefined}
          selectedLens={Platform.OS === 'ios' ? s.selectedLens || undefined : undefined}
        />

        {reviewing && selected ? (
          <Image
            source={{
              uri: `${frameUri(project.id, selected.imagePath)}?v=${encodeURIComponent(selected.createdAt)}`,
            }}
            style={styles.reviewImage}
            resizeMode="contain"
          />
        ) : null}

        <FrameScrubOverlay
          enabled={frames.length > 0 && !capturing && !reshootTarget}
          frameIndex={selectedIdx >= 0 ? selectedIdx + 1 : frames.length}
          frameCount={frames.length}
          onStep={stepSelectedFrame}
        />

        {reshootTarget ? (
          <View style={[styles.reshootBanner, { top: insets.top + 44 }]}>
            <Text style={styles.reshootBannerText}>
              Пересъёмка кадра №{reshootTarget.index} — нажмите затвор
            </Text>
            <Pressable onPress={() => setReshootFrameId(null)} hitSlop={8}>
              <Text style={styles.reshootCancel}>Отмена</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <Pressable
            onPress={() =>
              persistSettings({
                ...project,
                settings: {
                  ...s,
                  cameraFacing: s.cameraFacing === 'back' ? 'front' : 'back',
                },
              })
            }
            hitSlop={12}
          >
            <Ionicons name="camera-reverse" size={26} color="#fff" />
          </Pressable>
          <View style={styles.topBarRight}>
            <Pressable
              onPress={() => void onImportGallery()}
              disabled={importing || capturing}
              hitSlop={12}
            >
              <Ionicons name="images" size={26} color={importing ? '#888' : '#fff'} />
            </Pressable>
            <Pressable onPress={() => setSettingsOpen(true)} hitSlop={12}>
              <Ionicons name="options" size={26} color="#fff" />
            </Pressable>
          </View>
        </View>
      </View>

      <View style={[styles.controls, { paddingBottom: bottomPad + 88 }]}>
        <View style={styles.toolRow}>
          <IconBtn
            name="arrow-undo"
            disabled={frames.length === 0}
            onPress={() => {
              void deleteLastFrame(project).then(setProject);
            }}
          />
          <IconBtn
            name="trash-outline"
            disabled={!selected}
            onPress={() => selected && openFrameMenu(selected, true)}
          />
          <IconBtn
            name="camera-outline"
            disabled={frames.length === 0}
            onPress={() => startReshoot()}
          />
          <IconBtn
            name="play"
            accent
            disabled={frames.length === 0}
            onPress={() => navigation.navigate('Playback', { projectId })}
          />
          <IconBtn
            name="download-outline"
            disabled={frames.length === 0 || exporting}
            onPress={() => setExportOpen(true)}
          />
        </View>

        {pinnedOnionFrame ? (
          <Pressable style={styles.onionPinRow} onPress={clearOnionSkin}>
            <Text style={styles.onionPinText}>
              Просвет: кадр №{pinnedOnionFrame.index} · нажмите, чтобы снять
            </Text>
            <Text style={styles.onionPinClear}>×</Text>
          </Pressable>
        ) : null}

        <View style={styles.sliders}>
          <ThumbSlider
            label="Onion skin"
            value={s.onionSkinOpacity}
            minimumValue={0}
            maximumValue={1}
            step={0.01}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => setProject({ ...project, settings: { ...s, onionSkinOpacity: v } })}
            onChangeEnd={(v) =>
              persistSettings({ ...project, settings: { ...s, onionSkinOpacity: v } })
            }
          />
          <View style={styles.fpsBlock}>
          <StepperControl
            label="FPS"
            value={s.fps}
            step={0.5}
            min={1}
            max={60}
            format={(v) => v.toFixed(1)}
            onChange={(fps) => {
              setProject((p) => {
                if (!p) return p;
                const next = { ...p, settings: { ...p.settings, fps } };
                void saveProject(next);
                return next;
              });
            }}
          />
          <Text style={styles.durationHint}>
            ≈ {projectDurationSec(frames, s.fps).toFixed(2)} с
            {frames.length > 0 ? ` · ${frames.length} кадр.` : ''}
          </Text>
          </View>
        </View>

        <Timeline
          project={project}
          frames={frames}
          fps={Math.max(0.1, s.fps ?? 12)}
          cameraRatio={s.cameraRatio}
          selectedId={selectedFrameId}
          reshootId={reshootFrameId}
          onionSkinFrameId={s.onionSkinFrameId}
          thumbScale={timelineScale}
          onThumbScaleChange={setTimelineScale}
          onSelect={setSelectedFrameId}
          onLongPress={onFrameLongPress}
          onSwipeUp={(f) => void duplicateFrameFrom(f)}
          onSwipeDown={(f) => openFrameMenu(f, true)}
        />
      </View>

      <Pressable
        style={[styles.capture, { bottom: bottomPad + 16 }]}
        onPress={capture}
        disabled={capturing}
      >
        <View
          style={[
            styles.captureInner,
            capturing && styles.captureBusy,
            reshootTarget && styles.captureReshoot,
          ]}
        />
      </Pressable>

      <ExportSheet
        visible={exportOpen}
        busy={exporting}
        progress={exportProgress}
        progressLabel={exportFormat ? EXPORT_FORMAT_LABELS[exportFormat] : null}
        onClose={() => !exporting && setExportOpen(false)}
        onPick={(format) => runExport(format)}
      />

      <CameraSettingsModal
        visible={settingsOpen}
        project={project}
        availableLenses={lenses}
        availablePictureSizes={pictureSizes}
        onClose={() => setSettingsOpen(false)}
        onSave={async (p) => {
          setProject(await saveProject(p));
          setSettingsOpen(false);
        }}
      />

      <FrameActionsSheet
        visible={frameMenuFrame != null}
        frame={frameMenuFrame}
        onionPinnedHere={Boolean(
          frameMenuFrame && s.onionSkinFrameId === frameMenuFrame.id,
        )}
        hasPinnedOnionElsewhere={Boolean(
          s.onionSkinFrameId &&
            frameMenuFrame &&
            s.onionSkinFrameId !== frameMenuFrame.id,
        )}
        initialConfirmDelete={frameMenuDeleteConfirm}
        onClose={() => {
          setFrameMenuFrame(null);
          setFrameMenuDeleteConfirm(false);
        }}
        onOnion={() => frameMenuFrame && setOnionFromFrame(frameMenuFrame)}
        onClearOnion={clearOnionSkin}
        onDuplicate={() => frameMenuFrame && void duplicateFrameFrom(frameMenuFrame)}
        onReshoot={() => frameMenuFrame && startReshoot(frameMenuFrame.id)}
        onDelete={() => frameMenuFrame && void performDeleteFrame(frameMenuFrame)}
      />

      <SyncSheet visible={syncOpen} project={project} onClose={() => setSyncOpen(false)} />

      {importing ? (
        <View style={styles.importOverlay}>
          <ActivityIndicator color="#ffeb3b" size="large" />
          <Text style={styles.importOverlayText}>
            {importProgress
              ? `Импорт ${importProgress.done}/${importProgress.total}`
              : 'Открываем галерею…'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function parsePictureSize(s: string): { w: number; h: number } {
  const m = s.match(/(\d+)\s*x\s*(\d+)/i);
  if (m) return { w: Number(m[1]), h: Number(m[2]) };
  return { w: 0, h: 0 };
}

type IonName = ComponentProps<typeof Ionicons>['name'];

function IconBtn({
  name,
  onPress,
  disabled,
  accent,
}: {
  name: IonName;
  onPress: () => void;
  disabled?: boolean;
  accent?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={[styles.iconBtn, disabled && styles.iconBtnDisabled, accent && !disabled && styles.iconBtnAccent]}
    >
      <Ionicons
        name={name}
        size={22}
        color={disabled ? '#555' : accent ? '#0a0a0f' : '#fff'}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0a0a0f' },
  centered: { flex: 1, backgroundColor: '#0a0a0f', justifyContent: 'center', alignItems: 'center', padding: 24 },
  permissionText: { color: '#ccc', marginBottom: 16, textAlign: 'center' },
  permissionHint: { color: '#666', marginTop: 12, fontSize: 12, textAlign: 'center' },
  permissionBtn: { backgroundColor: '#ffeb3b', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  permissionBtnText: { color: '#0a0a0f', fontWeight: '600' },
  cameraWrap: { flex: 1, width: '100%', backgroundColor: '#000' },
  reviewImage: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    zIndex: 1,
  },
  topBar: {
    position: 'absolute',
    right: 12,
    left: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    zIndex: 3,
  },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  importOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 25,
  },
  importOverlayText: { color: '#fff', marginTop: 12, fontSize: 14 },
  onionPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#1a2433',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#3d5a80',
  },
  onionPinText: { flex: 1, color: '#9ec5e8', fontSize: 12 },
  onionPinClear: { color: '#9ec5e8', fontSize: 18, paddingLeft: 8, fontWeight: '600' },
  sliders: { paddingHorizontal: 8, marginBottom: 4 },
  fpsBlock: { marginBottom: 2 },
  durationHint: {
    color: '#777',
    fontSize: 11,
    paddingHorizontal: 10,
    marginTop: -2,
    marginBottom: 4,
  },
  controls: { paddingTop: 6 },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#1e1e2a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnAccent: { backgroundColor: '#ffeb3b' },
  iconBtnDisabled: { opacity: 0.35 },
  capture: {
    position: 'absolute',
    alignSelf: 'center',
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  captureInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff' },
  captureBusy: { backgroundColor: '#999' },
  captureReshoot: { backgroundColor: '#ffeb3b' },
  reshootBanner: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,235,59,0.92)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  reshootBannerText: { flex: 1, color: '#0a0a0f', fontSize: 12, fontWeight: '600', marginRight: 8 },
  reshootCancel: { color: '#0a0a0f', fontSize: 13, fontWeight: '700' },
  exportOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  exportText: { color: '#fff', marginBottom: 12 },
});
