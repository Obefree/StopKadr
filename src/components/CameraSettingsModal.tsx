import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StopMotionProject } from '../models/types';
import { CAMERA_RATIOS, CameraRatio, type CameraFacing } from '../models/cameraTypes';
import type { ExportResolution } from '../models/types';
import type { LensOption } from '../camera/lensOptions';
import { ThumbSlider } from './ThumbSlider';
import { StepperControl } from './StepperControl';

type Props = {
  visible: boolean;
  project: StopMotionProject;
  lensOptions: LensOption[];
  availablePictureSizes: string[];
  /** Объективы только для задней камеры */
  backCameraOnly: boolean;
  onClose: () => void;
  onSave: (p: StopMotionProject) => void;
};

function ratioChipLabel(r: CameraRatio): string {
  return r.replace(':', '∶');
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function CameraSettingsModal({
  visible,
  project,
  lensOptions,
  availablePictureSizes,
  backCameraOnly,
  onClose,
  onSave,
}: Props) {
  const [local, setLocal] = useState(project);

  useEffect(() => {
    if (visible) setLocal(project);
  }, [visible, project]);

  const setCam = (patch: Partial<StopMotionProject['settings']>) => {
    setLocal({ ...local, settings: { ...local.settings, ...patch } });
  };

  const setFacing = (facing: CameraFacing) => {
    const patch: Partial<StopMotionProject['settings']> = { cameraFacing: facing };
    if (local.settings.cameraFacing !== facing) {
      patch.selectedLens = '';
      if (facing === 'back') patch.zoom = 0;
    }
    setCam(patch);
  };

  const pickLens = (opt: LensOption) => {
    const patch: Partial<StopMotionProject['settings']> = {
      selectedLens: opt.id,
    };
    if (Platform.OS === 'android' && opt.zoomHint != null) {
      patch.zoom = opt.zoomHint;
    }
    setCam(patch);
  };

  const showLenses = backCameraOnly && lensOptions.length > 0;
  const sizeLimit = local.settings.captureMaxResolution !== false ? 24 : 12;
  const sizesShown = availablePictureSizes.slice(0, sizeLimit);
  const maxQuality = local.settings.captureMaxResolution !== false;

  const exportResolutions: { id: ExportResolution; label: string }[] = [
    { id: 'fullHD1080', label: '1080p' },
    { id: 'hd720', label: '720p' },
    { id: 'vertical1080x1920', label: '9:16' },
    { id: 'square1080', label: '1:1' },
    { id: 'originalAspect', label: 'Original' },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ScrollView style={styles.scroll}>
            <Text style={styles.title}>Настройки</Text>

            <Text style={styles.section}>Камера</Text>
            <View style={styles.row}>
              <Chip
                label="Задняя"
                active={local.settings.cameraFacing === 'back'}
                onPress={() => setFacing('back')}
              />
              <Chip
                label="Фронт"
                active={local.settings.cameraFacing === 'front'}
                onPress={() => setFacing('front')}
              />
            </View>

            {showLenses ? (
              <>
                <Text style={styles.label}>
                  {Platform.OS === 'ios'
                    ? 'Объектив (задняя)'
                    : 'Объектив (задняя, физические камеры)'}
                </Text>
                <View style={styles.rowWrap}>
                  <Chip
                    label="Авто"
                    active={!local.settings.selectedLens}
                    onPress={() => setCam({ selectedLens: '', zoom: 0 })}
                  />
                  {lensOptions
                    .filter((o) => o.id)
                    .map((opt) => (
                      <Chip
                        key={opt.id}
                        label={opt.label}
                        active={local.settings.selectedLens === opt.id}
                        onPress={() => pickLens(opt)}
                      />
                    ))}
                </View>
                {Platform.OS === 'android' ? (
                  <Text style={styles.hint}>
                    На Android объектив переключается через зум CameraX (0.5× / 1× / tele). После
                    выбора можно подстроить щипком на превью.
                  </Text>
                ) : null}
              </>
            ) : null}

            <Text style={styles.label}>Формат кадра (16∶9 широкий, 4∶3, 1∶1)</Text>
            <View style={styles.row}>
              {CAMERA_RATIOS.map((r) => (
                <Chip
                  key={r}
                  label={ratioChipLabel(r)}
                  active={local.settings.cameraRatio === r}
                  onPress={() => setCam({ cameraRatio: r, pictureSize: '' })}
                />
              ))}
            </View>

            <Pressable
              style={styles.toggleRow}
              onPress={() => {
                const next = local.settings.captureMaxResolution === false;
                setCam({
                  captureMaxResolution: !next,
                  captureQuality: !next ? 1 : local.settings.captureQuality,
                });
              }}
            >
              <Text style={styles.toggleText}>Макс. качество сенсора</Text>
              <Text style={styles.toggleText}>{maxQuality ? 'Вкл' : 'Выкл'}</Text>
            </Pressable>
            <Text style={styles.hint}>
              Вкл: JPEG 100%, кадр не уменьшается до размера превью (только обрезка по формату).
              Выкл: как раньше — подгонка под рамку onion skin.
            </Text>

            <Text style={styles.label}>Разрешение снимка (сенсор)</Text>
            <View style={styles.rowWrap}>
              <Chip
                label={maxQuality ? 'Макс. авто' : 'Авто'}
                active={!local.settings.pictureSize}
                onPress={() => setCam({ pictureSize: '' })}
              />
              {sizesShown.map((size) => (
                <Chip
                  key={size}
                  label={size}
                  active={local.settings.pictureSize === size}
                  onPress={() => setCam({ pictureSize: size })}
                />
              ))}
            </View>

            <Text style={styles.hint}>
              Зум: щипок двумя пальцами или свайп вверх/вниз по экрану камеры.
            </Text>

            {!maxQuality ? (
              <ThumbSlider
                label="JPEG качество"
                value={local.settings.captureQuality}
                minimumValue={0.5}
                maximumValue={1}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => setCam({ captureQuality: v })}
              />
            ) : null}

            <Text style={styles.label}>Фокус</Text>
            <View style={styles.row}>
              <Chip
                label="Авто"
                active={local.settings.continuousAutofocus}
                onPress={() => setCam({ continuousAutofocus: true, lockFocus: false })}
              />
              <Chip
                label="Ручной (тап)"
                active={!local.settings.continuousAutofocus}
                onPress={() => setCam({ continuousAutofocus: false, lockFocus: true })}
              />
            </View>
            <Text style={styles.hint}>
              Авто: непрерывный AF. Ручной: долгое нажатие на превью — фокус в точке и фиксация
              (жёлтая рамка). Полноценный ручной диапазон (кольца как в Pro) — в планах.
            </Text>

            <Text style={styles.label}>Вспышка</Text>
            <View style={styles.row}>
              {(['off', 'auto', 'on'] as const).map((f) => (
                <Chip
                  key={f}
                  label={f === 'off' ? 'Выкл' : f === 'auto' ? 'Авто' : 'Вкл'}
                  active={local.settings.flash === f}
                  onPress={() => setCam({ flash: f })}
                />
              ))}
            </View>

            <Pressable
              style={styles.toggleRow}
              onPress={() => setCam({ enableTorch: !local.settings.enableTorch })}
            >
              <Text style={styles.toggleText}>Фонарик (torch)</Text>
              <Text style={styles.toggleText}>{local.settings.enableTorch ? 'Вкл' : 'Выкл'}</Text>
            </Pressable>

            <Pressable
              style={styles.toggleRow}
              onPress={() =>
                setCam({ shutterSoundEnabled: !Boolean(local.settings.shutterSoundEnabled) })
              }
            >
              <Text style={styles.toggleText}>Звук затвора</Text>
              <Text style={styles.toggleText}>
                {local.settings.shutterSoundEnabled ? 'Вкл' : 'Выкл'}
              </Text>
            </Pressable>
            <Text style={styles.hint}>
              По умолчанию выкл. На Android при «Вкл» — звук приложения; в беззвучном режиме телефона
              система может всё равно молчать.
            </Text>

            <Pressable
              style={styles.toggleRow}
              onPress={() => setCam({ mirrorFrontCamera: !local.settings.mirrorFrontCamera })}
            >
              <Text style={styles.toggleText}>Зеркало (фронт)</Text>
              <Text style={styles.toggleText}>{local.settings.mirrorFrontCamera ? 'Вкл' : 'Выкл'}</Text>
            </Pressable>

            <Text style={styles.section}>Редактор</Text>

            <Pressable
              style={styles.toggleRow}
              onPress={() =>
                setCam({
                  confirmBeforeFrameDelete: !local.settings.confirmBeforeFrameDelete,
                })
              }
            >
              <Text style={styles.toggleText}>Подтверждать удаление кадра</Text>
              <Text style={styles.toggleText}>
                {local.settings.confirmBeforeFrameDelete !== false ? 'Вкл' : 'Выкл'}
              </Text>
            </Pressable>
            <Text style={styles.hint}>
              Выкл: удаление свайпом вниз и из меню без окна. Вернуть подтверждение можно здесь.
            </Text>

            <Text style={styles.section}>Съёмка</Text>

            <StepperControl
              label="FPS"
              value={local.settings.fps}
              step={0.5}
              min={1}
              max={60}
              format={(v) => v.toFixed(1)}
              onChange={(fps) => setCam({ fps })}
            />

            <StepperControl
              label="Задержка съёмки (с)"
              value={local.settings.captureDelaySeconds}
              step={0.1}
              min={0}
              max={30}
              format={(v) => v.toFixed(1)}
              onChange={(captureDelaySeconds) => setCam({ captureDelaySeconds })}
            />

            <ThumbSlider
              label="Onion skin"
              value={local.settings.onionSkinOpacity}
              minimumValue={0}
              maximumValue={1}
              step={0.01}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => setCam({ onionSkinOpacity: v })}
            />

            <Pressable
              style={styles.toggleRow}
              onPress={() => setCam({ showGrid: !local.settings.showGrid })}
            >
              <Text style={styles.toggleText}>Сетка</Text>
              <Text style={styles.toggleText}>{local.settings.showGrid ? 'Вкл' : 'Выкл'}</Text>
            </Pressable>

            <Text style={styles.section}>Экспорт видео</Text>
            <View style={styles.rowWrap}>
              {exportResolutions.map((r) => (
                <Chip
                  key={r.id}
                  label={r.label}
                  active={local.settings.resolution === r.id}
                  onPress={() => setCam({ resolution: r.id })}
                />
              ))}
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable onPress={onClose}>
              <Text style={styles.cancel}>Отмена</Text>
            </Pressable>
            <Pressable onPress={() => onSave(local)}>
              <Text style={styles.save}>Сохранить</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  card: {
    backgroundColor: '#1a1a24',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '88%',
  },
  scroll: { padding: 20 },
  title: { color: '#fff', fontSize: 20, fontWeight: '700', marginBottom: 8 },
  section: { color: '#ffeb3b', fontWeight: '600', marginTop: 16, marginBottom: 8 },
  label: { color: '#aaa', fontSize: 12, marginBottom: 6, marginTop: 4 },
  hint: { color: '#666', fontSize: 11, marginBottom: 10, lineHeight: 16 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#2a2a36',
  },
  chipActive: { backgroundColor: '#ffeb3b' },
  chipText: { color: '#ccc', fontSize: 13 },
  chipTextActive: { color: '#0a0a0f', fontWeight: '600' },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#333',
  },
  toggleText: { color: '#fff', fontSize: 15 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 24,
    padding: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#333',
  },
  cancel: { color: '#888', fontSize: 16 },
  save: { color: '#ffeb3b', fontSize: 16, fontWeight: '700' },
});
