import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { RootStackParamList } from '../navigation/types';
import {
  FrameItem,
  lastFrame,
  mergeProjectSettings,
  resolveOnionFrame,
  sortFrames,
  type StopMotionProject,
} from '../models/types';
import {
  addFrame,
  deleteFrame,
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
import { loadBackLensOptions, type LensOption } from '../camera/lensOptions';
import { projectWithFlippedCamera } from '../camera/switchCameraFacing';
import { ThumbSlider } from '../components/ThumbSlider';
import { FpsStepper } from '../components/FpsStepper';
import type { FocusMode } from 'expo-camera';
import { ExportFormat, EXPORT_FORMAT_LABELS } from '../export/exportTypes';
import { getExportBlockReason } from '../export/videoExport';
import { exportAndSave } from '../sync/saveExport';
import { ExportSheet } from '../components/ExportSheet';
import { FrameActionsSheet, type FrameMenuAnchor } from '../components/FrameActionsSheet';
import { FrameScrubOverlay } from '../components/FrameScrubOverlay';
import { SyncSheet } from '../components/SyncSheet';
import { pickAndImportGalleryFrames } from '../import/importFromGallery';
import { CaptureButton } from '../components/CaptureButton';
import { applyUndo, type UndoAction } from '../editor/editorUndo';
import { useEditorImmersive } from '../hooks/useEditorImmersive';

type Props = NativeStackScreenProps<RootStackParamList, 'Editor'>;

export default function EditorScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const isFocused = useIsFocused();
  const { width: winW, height: winH } = useWindowDimensions();
  const landscape = winW > winH;
  const insets = useSafeAreaInsets();
  const immersive = isFocused;
  useEditorImmersive(immersive);
  const editorCameraRef = useRef<EditorCameraHandle>(null);
  const [lensOptions, setLensOptions] = useState<LensOption[]>([]);
  const [pictureSizes, setPictureSizes] = useState<string[]>([]);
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
  const [frameMenuAnchor, setFrameMenuAnchor] = useState<FrameMenuAnchor | null>(null);
  const [frameMenuDeleteConfirm, setFrameMenuDeleteConfirm] = useState(false);
  const [timelineScale, setTimelineScale] = useState(1);
  const [liveZoom, setLiveZoom] = useState(0);
  const [focusPulse, setFocusPulse] = useState(false);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoStack = useRef<UndoAction[]>([]);
  const [canUndo, setCanUndo] = useState(false);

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
    undoStack.current = [];
    setCanUndo(false);
  }, [projectId]);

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
      headerShown: !landscape,
      headerRight: () => (
        <Pressable onPress={() => setSyncOpen(true)} hitSlop={12} style={{ marginRight: 8 }}>
          <Text style={{ color: '#ffeb3b', fontWeight: '600' }}>Сохранить</Text>
        </Pressable>
      ),
    });
  }, [navigation, landscape]);

  useEffect(() => {
    setFrameMenuFrame(null);
    setFrameMenuAnchor(null);
    setFrameMenuDeleteConfirm(false);
  }, [landscape]);

  const refreshCameraCapabilities = useCallback(async () => {
    const camera = editorCameraRef.current?.getCamera();
    if (!camera) return;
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
    let iosLensIds: string[] = [];
    try {
      iosLensIds = await camera.getAvailableLensesAsync();
    } catch {
      iosLensIds = [];
    }
    const options = await loadBackLensOptions(iosLensIds);
    setLensOptions(options);
  }, []);

  const onCameraReady = useCallback(() => {
    void refreshCameraCapabilities();
  }, [refreshCameraCapabilities]);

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

  const persistSettings = async (next: StopMotionProject) => {
    const saved = await saveProject({
      ...next,
      settings: mergeProjectSettings(next.settings),
    });
    setProject(saved);
    return saved;
  };

  const pushUndo = (action: UndoAction) => {
    undoStack.current.push(action);
    setCanUndo(true);
  };

  const handleUndo = async () => {
    const action = undoStack.current.pop();
    if (!action || !project) return;
    setCanUndo(undoStack.current.length > 0);
    try {
      const { project: next, selectedFrameId: nextSel } = await applyUndo(project, action);
      const saved = await saveProject(next);
      setProject(saved);
      if (nextSel !== undefined) setSelectedFrameId(nextSel);
      if (reshootFrameId && !saved.frames.some((f) => f.id === reshootFrameId)) {
        setReshootFrameId(null);
      }
    } catch (e) {
      Alert.alert('Отмена', e instanceof Error ? e.message : 'Не удалось отменить');
    }
  };

  const capture = async () => {
    if (capturing || !cameraActive) return;
    setCapturing(true);
    try {
      if (s.captureDelaySeconds > 0) {
        await new Promise((r) => setTimeout(r, s.captureDelaySeconds * 1000));
      }
      const maxRes = s.captureMaxResolution !== false;
      const uri = await editorCameraRef.current?.takeFrame(s.captureQuality, maxRes);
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
        if (newest) {
          setSelectedFrameId(newest.id);
          pushUndo({ kind: 'added-frame', frameId: newest.id });
        }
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
        const sorted = sortFrames(updated);
        const importedIds = sorted.slice(-imported).map((f) => f.id);
        setProject(updated);
        const newest = sorted.at(-1);
        if (newest) setSelectedFrameId(newest.id);
        pushUndo({ kind: 'removed-import', frameIds: importedIds });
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
  const lastFrameItem = frames.at(-1);
  /** Просмотр старого кадра в ленте — не режим съёмки; иначе reviewImage перекрывает просвет. */
  const isLiveShooting =
    !reshootTarget &&
    frames.length > 0 &&
    (!selected || !lastFrameItem || selected.id === lastFrameItem.id);
  const reviewing = Boolean(
    selected && !capturing && !reshootTarget && !isLiveShooting,
  );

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

  const performDeleteFrame = async (frame: FrameItem, baseProject: StopMotionProject = project!) => {
    try {
      const baseSettings = baseProject.settings;
      const priorSelectedId = selectedFrameId;
      const priorOnionPin = baseSettings.onionSkinFrameId;
      pushUndo({
        kind: 'deleted-frame',
        frame,
        priorSelectedId,
        priorOnionPin,
      });
      let updated = await deleteFrame(baseProject, frame);
      if (baseSettings.onionSkinFrameId === frame.id) {
        updated = {
          ...updated,
          settings: mergeProjectSettings({
            ...updated.settings,
            onionSkinFrameId: null,
          }),
        };
        updated = await saveProject(updated);
      }
      setProject(updated);
      if (selectedFrameId === frame.id) {
        const sorted = sortFrames(updated);
        setSelectedFrameId(sorted.at(-1)?.id ?? null);
      }
      if (reshootFrameId === frame.id) setReshootFrameId(null);
    } catch (e) {
      Alert.alert('Удалить', e instanceof Error ? e.message : 'Не удалось удалить кадр');
    }
  };

  const closeFrameMenu = () => {
    setFrameMenuFrame(null);
    setFrameMenuAnchor(null);
    setFrameMenuDeleteConfirm(false);
  };

  const askBeforeDelete = s.confirmBeforeFrameDelete !== false;

  const requestDeleteFrame = (frame: FrameItem, anchor: FrameMenuAnchor) => {
    if (!askBeforeDelete) {
      void performDeleteFrame(frame);
      return;
    }
    openFrameMenu(frame, anchor, true);
  };

  const openFrameMenu = (frame: FrameItem, anchor: FrameMenuAnchor, deleteConfirm = false) => {
    if (deleteConfirm && !askBeforeDelete) {
      void performDeleteFrame(frame);
      return;
    }
    setSelectedFrameId(frame.id);
    setFrameMenuFrame(frame);
    setFrameMenuAnchor(anchor);
    setFrameMenuDeleteConfirm(deleteConfirm);
  };

  const duplicateFrameFrom = async (frame: (typeof frames)[0]) => {
    try {
      const updated = await duplicateFrameAfter(project, frame);
      setProject(updated);
      const next = sortFrames(updated).find((f) => f.index === frame.index + 1);
      if (next) {
        setSelectedFrameId(next.id);
        pushUndo({ kind: 'duplicated-frame', frame: next });
      }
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

  const onFrameLongPress = (frame: FrameItem, anchor: FrameMenuAnchor) => {
    openFrameMenu(frame, anchor, false);
  };

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);
  const mirror = s.cameraFacing === 'front' && s.mirrorFrontCamera;

  const effectivePictureSize =
    s.pictureSize ||
    (s.captureMaxResolution !== false && pictureSizes[0] ? pictureSizes[0] : '');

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

  const shutter = (
    <CaptureButton
      onPress={capture}
      disabled={capturing}
      capturing={capturing}
      reshoot={Boolean(reshootTarget)}
      size={landscape ? 'large' : 'normal'}
    />
  );

  const flipCamera = () => {
    if (!project) return;
    const next = projectWithFlippedCamera(project);
    setProject(next);
    void persistSettings(next);
  };

  const timelineEl = (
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
      onSwipeDown={(f, anchor) => requestDeleteFrame(f, anchor)}
    />
  );

  const cameraStage = (
    <>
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
        showOnion={!reviewing && !capturing && Boolean(onionUri)}
        showGrid={s.showGrid}
        gridDivisions={s.gridDivisions}
        onCameraReady={onCameraReady}
        onMountError={onMountError}
        onZoomChange={setZoomLocal}
        onZoomCommit={commitZoom}
        onFocusAt={handleFocusAt}
        onAvailableLenses={() => void refreshCameraCapabilities()}
        pictureSize={effectivePictureSize || undefined}
        selectedLens={
          s.cameraFacing === 'back' && Platform.OS === 'ios' && s.selectedLens
            ? s.selectedLens
            : undefined
        }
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
        <View
          style={[
            styles.reshootBanner,
            { top: landscape ? 52 : insets.top + 44 },
          ]}
        >
          <Text style={styles.reshootBannerText}>
            Пересъёмка №{reshootTarget.index}
          </Text>
          <Pressable onPress={() => setReshootFrameId(null)} hitSlop={8}>
            <Text style={styles.reshootCancel}>Отмена</Text>
          </Pressable>
        </View>
      ) : null}
      {!landscape ? (
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <Pressable onPress={flipCamera} hitSlop={12}>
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
      ) : null}
    </>
  );

  const landscapeChrome = (
    <View style={styles.landscapeChrome} pointerEvents="box-none">
      <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.landscapeChromeBtn}>
        <Ionicons name="chevron-back" size={28} color="#fff" />
      </Pressable>
      <View style={styles.landscapeChromeRight}>
        <Pressable onPress={() => setSyncOpen(true)} hitSlop={12} style={styles.landscapeChromeBtn}>
          <Ionicons name="cloud-upload-outline" size={24} color="#ffeb3b" />
        </Pressable>
      </View>
    </View>
  );

  const landscapeRail = (
    <View style={styles.landscapeRail}>
      <View style={styles.landscapeRailGroup}>
        <Pressable onPress={flipCamera} hitSlop={10} style={styles.railIconBtn}>
          <Ionicons name="camera-reverse" size={24} color="#fff" />
        </Pressable>
        <Pressable
          onPress={() => void onImportGallery()}
          disabled={importing || capturing}
          hitSlop={10}
          style={styles.railIconBtn}
        >
          <Ionicons name="images" size={24} color={importing ? '#888' : '#fff'} />
        </Pressable>
        <Pressable onPress={() => setSettingsOpen(true)} hitSlop={10} style={styles.railIconBtn}>
          <Ionicons name="options" size={24} color="#fff" />
        </Pressable>
      </View>
      <View style={styles.landscapeRailShutter}>{shutter}</View>
      <View style={styles.landscapeRailGroup}>
        <IconBtn name="arrow-undo" disabled={!canUndo} onPress={() => void handleUndo()} />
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
    </View>
  );

  return (
    <View style={[styles.root, landscape && styles.rootLandscape]}>
      {immersive ? <StatusBar hidden translucent /> : null}
      {landscape ? (
        <SafeAreaView style={styles.landscapeSafe} edges={['left', 'right']}>
          <View style={styles.landscapeBody}>
            <View style={styles.landscapeCameraCol}>
              <View style={styles.landscapeCameraStack}>
                <View style={styles.cameraWrap}>{cameraStage}</View>
                {landscapeChrome}
              </View>
              {pinnedOnionFrame ? (
                <Pressable style={styles.onionPinRowCompact} onPress={clearOnionSkin}>
                  <Text style={styles.onionPinText} numberOfLines={1}>
                    Просвет №{pinnedOnionFrame.index} ×
                  </Text>
                </Pressable>
              ) : null}
              <View style={styles.landscapeTimeline}>{timelineEl}</View>
            </View>
            {landscapeRail}
          </View>
        </SafeAreaView>
      ) : (
        <>
          <View style={styles.portraitMain}>
            <View style={styles.cameraWrap}>{cameraStage}</View>
            <View style={styles.shutterBar}>{shutter}</View>
          </View>
          <SafeAreaView edges={['bottom']} style={styles.portraitControlsSafe}>
          <View style={styles.controls}>
            <View style={styles.toolRow}>
              <IconBtn name="arrow-undo" disabled={!canUndo} onPress={() => void handleUndo()} />
              <IconBtn
                name="trash-outline"
                disabled={!selected}
                onPress={() => {
                  if (!selected) return;
                  if (!askBeforeDelete) {
                    void performDeleteFrame(selected);
                    return;
                  }
                  Alert.alert('Удалить', `Кадр №${selected.index}?`, [
                    { text: 'Отмена', style: 'cancel' },
                    { text: 'Удалить', style: 'destructive', onPress: () => void performDeleteFrame(selected) },
                  ]);
                }}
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
              <FpsStepper
                value={s.fps}
                onChange={(fps) => {
                  void persistSettings({ ...project, settings: { ...s, fps } });
                }}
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
                label="Onion"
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
            </View>
            {timelineEl}
          </View>
          </SafeAreaView>
        </>
      )}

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
        lensOptions={lensOptions}
        availablePictureSizes={pictureSizes}
        backCameraOnly={s.cameraFacing === 'back'}
        onClose={() => setSettingsOpen(false)}
        onSave={async (p) => {
          const saved = await saveProject({
            ...p,
            settings: mergeProjectSettings(p.settings),
          });
          setProject(saved);
          setSettingsOpen(false);
        }}
      />

      <FrameActionsSheet
        visible={frameMenuFrame != null && frameMenuAnchor != null}
        frame={frameMenuFrame}
        anchor={frameMenuAnchor}
        windowWidth={winW}
        windowHeight={winH}
        landscape={landscape}
        onionPinnedHere={Boolean(
          frameMenuFrame && s.onionSkinFrameId === frameMenuFrame.id,
        )}
        hasPinnedOnionElsewhere={Boolean(
          s.onionSkinFrameId &&
            frameMenuFrame &&
            s.onionSkinFrameId !== frameMenuFrame.id,
        )}
        initialConfirmDelete={frameMenuDeleteConfirm}
        askBeforeDelete={askBeforeDelete}
        onClose={closeFrameMenu}
        onOnion={() => frameMenuFrame && setOnionFromFrame(frameMenuFrame)}
        onClearOnion={clearOnionSkin}
        onDuplicate={() => frameMenuFrame && void duplicateFrameFrom(frameMenuFrame)}
        onReshoot={() => frameMenuFrame && startReshoot(frameMenuFrame.id)}
        onDelete={async (opts) => {
          let base = project!;
          if (opts?.skipConfirmInFuture) {
            base = await persistSettings({
              ...project!,
              settings: mergeProjectSettings({
                ...project!.settings,
                confirmBeforeFrameDelete: false,
              }),
            });
          }
          if (frameMenuFrame) await performDeleteFrame(frameMenuFrame, base);
        }}
        onRememberSkipConfirm={() => {
          void persistSettings({
            ...project!,
            settings: mergeProjectSettings({
              ...project!.settings,
              confirmBeforeFrameDelete: false,
            }),
          });
        }}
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
  size = 'normal',
}: {
  name: IonName;
  onPress: () => void;
  disabled?: boolean;
  accent?: boolean;
  size?: 'small' | 'normal';
}) {
  const dim = size === 'small' ? 32 : 40;
  const iconSize = size === 'small' ? 18 : 22;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={[
        styles.iconBtn,
        { width: dim, height: dim },
        disabled && styles.iconBtnDisabled,
        accent && !disabled && styles.iconBtnAccent,
      ]}
    >
      <Ionicons
        name={name}
        size={iconSize}
        color={disabled ? '#555' : accent ? '#0a0a0f' : '#fff'}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0a0a0f' },
  rootLandscape: { backgroundColor: '#000' },
  landscapeSafe: { flex: 1, backgroundColor: '#000' },
  landscapeBody: { flex: 1, flexDirection: 'row', minHeight: 0 },
  landscapeCameraCol: { flex: 1, minWidth: 0, minHeight: 0 },
  landscapeCameraStack: { flex: 1, minHeight: 0, position: 'relative' },
  landscapeChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 4,
    zIndex: 6,
  },
  landscapeChromeRight: { flexDirection: 'row', alignItems: 'center' },
  landscapeChromeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  landscapeRail: {
    width: 76,
    flexShrink: 0,
    backgroundColor: '#0a0a0f',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: '#2a2a38',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 14,
  },
  landscapeRailGroup: { alignItems: 'center', gap: 10 },
  landscapeRailShutter: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  landscapeTimeline: {
    flexShrink: 0,
    maxHeight: 96,
    backgroundColor: '#0a0a0f',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#2a2a38',
  },
  portraitMain: { flex: 1, minHeight: 0 },
  shutterBar: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    paddingBottom: 6,
    backgroundColor: '#0a0a0f',
  },
  portraitControlsSafe: { flexShrink: 0, backgroundColor: '#0a0a0f' },
  railIconBtn: { padding: 6 },
  onionPinRowCompact: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#1a2433',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#3d5a80',
  },
  centered: { flex: 1, backgroundColor: '#0a0a0f', justifyContent: 'center', alignItems: 'center', padding: 24 },
  permissionText: { color: '#ccc', marginBottom: 16, textAlign: 'center' },
  permissionHint: { color: '#666', marginTop: 12, fontSize: 12, textAlign: 'center' },
  permissionBtn: { backgroundColor: '#ffeb3b', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  permissionBtnText: { color: '#0a0a0f', fontWeight: '600' },
  cameraWrap: {
    flex: 1,
    width: '100%',
    backgroundColor: '#000',
    position: 'relative',
    overflow: 'hidden',
  },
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
    zIndex: 8,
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
  controls: { flexShrink: 0, paddingTop: 6 },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 2,
  },
  iconBtn: {
    borderRadius: 8,
    backgroundColor: '#1e1e2a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnAccent: { backgroundColor: '#ffeb3b' },
  iconBtnDisabled: { opacity: 0.35 },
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
