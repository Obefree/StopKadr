import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { FrameItem } from '../models/types';

export type FrameMenuAnchor = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const MENU_W = 176;

type Props = {
  visible: boolean;
  frame: FrameItem | null;
  anchor: FrameMenuAnchor | null;
  /** Текущий размер окна редактора (не Modal). */
  windowWidth: number;
  windowHeight: number;
  landscape: boolean;
  onionPinnedHere: boolean;
  hasPinnedOnionElsewhere: boolean;
  initialConfirmDelete?: boolean;
  /** false — удаление сразу, без окна и галочки «не спрашивать». */
  askBeforeDelete: boolean;
  onClose: () => void;
  onOnion: () => void;
  onClearOnion: () => void;
  onDuplicate: () => void;
  onReshoot: () => void;
  onDelete: (opts?: { skipConfirmInFuture?: boolean }) => void | Promise<void>;
  /** Сохранить «не спрашивать» сразу при отметке галочки. */
  onRememberSkipConfirm?: () => void;
};

type Step = 'menu' | 'confirm-delete';

function menuPosition(
  anchor: FrameMenuAnchor,
  winW: number,
  winH: number,
  menuH: number,
  landscape: boolean,
): { left: number; top: number } {
  let left = anchor.x + anchor.width / 2 - MENU_W / 2;
  left = Math.max(8, Math.min(left, winW - MENU_W - 8));

  let top = anchor.y - menuH - 8;
  if (top < 8 || (landscape && top < 24)) {
    top = anchor.y + anchor.height + 8;
  }
  top = Math.max(8, Math.min(top, winH - menuH - 8));
  return { left, top };
}

/** Оверлей в дереве редактора — без Modal (Modal в landscape ломает ориентацию на Android). */
export function FrameActionsSheet({
  visible,
  frame,
  anchor,
  windowWidth,
  windowHeight,
  landscape,
  onionPinnedHere,
  hasPinnedOnionElsewhere,
  initialConfirmDelete = false,
  askBeforeDelete,
  onClose,
  onOnion,
  onClearOnion,
  onDuplicate,
  onReshoot,
  onDelete,
  onRememberSkipConfirm,
}: Props) {
  const [step, setStep] = useState<Step>('menu');
  const [skipConfirmNext, setSkipConfirmNext] = useState(false);

  useEffect(() => {
    if (visible) {
      const confirmStep = askBeforeDelete && initialConfirmDelete;
      setStep(confirmStep ? 'confirm-delete' : 'menu');
      setSkipConfirmNext(false);
    }
  }, [visible, frame?.id, initialConfirmDelete, askBeforeDelete]);

  if (!visible || !frame || !anchor) return null;

  const close = () => {
    setStep('menu');
    onClose();
  };

  const menuH = step === 'menu' ? estimateMenuHeight(onionPinnedHere, hasPinnedOnionElsewhere) : 168;
  const { left, top } = menuPosition(anchor, windowWidth, windowHeight, menuH, landscape);

  return (
    <View style={styles.host} pointerEvents="box-none">
      <Pressable style={styles.backdrop} onPress={close} />
      <View style={[styles.popover, { left, top, width: MENU_W }]} pointerEvents="auto">
        {step === 'menu' ? (
          <>
            <Text style={styles.title}>Кадр №{frame.index}</Text>

            {onionPinnedHere ? (
              <MenuRow
                icon="contrast-outline"
                label="Снять просвет"
                onPress={() => {
                  onClearOnion();
                  close();
                }}
              />
            ) : (
              <MenuRow
                icon="contrast-outline"
                label="Просвет"
                onPress={() => {
                  onOnion();
                  close();
                }}
              />
            )}
            {hasPinnedOnionElsewhere && !onionPinnedHere ? (
              <MenuRow
                icon="close-circle-outline"
                label="Сброс просвета"
                onPress={() => {
                  onClearOnion();
                  close();
                }}
              />
            ) : null}

            <MenuRow icon="copy-outline" label="Дублировать" onPress={() => { onDuplicate(); close(); }} />
            <MenuRow icon="camera-reverse-outline" label="Переснять" onPress={() => { onReshoot(); close(); }} />
            <MenuRow
              icon="trash-outline"
              label="Удалить"
              tone="danger"
              onPress={() => {
                if (askBeforeDelete) {
                  setStep('confirm-delete');
                  return;
                }
                void onDelete();
                close();
              }}
            />
          </>
        ) : (
          <>
            <Text style={styles.title}>Удалить №{frame.index}?</Text>
            <Text style={styles.confirmHint}>Можно отменить кнопкой ↩</Text>
            <Pressable
              style={styles.skipRow}
              onPress={() => {
                setSkipConfirmNext((v) => {
                  const next = !v;
                  if (next) onRememberSkipConfirm?.();
                  return next;
                });
              }}
            >
              <Ionicons
                name={skipConfirmNext ? 'checkbox' : 'square-outline'}
                size={18}
                color={skipConfirmNext ? '#ffeb3b' : '#888'}
              />
              <Text style={styles.skipLabel}>Больше не спрашивать</Text>
            </Pressable>
            <Pressable
              style={styles.dangerBtn}
              onPress={() => {
                void onDelete({ skipConfirmInFuture: skipConfirmNext });
                close();
              }}
            >
              <Text style={styles.dangerBtnText}>Удалить</Text>
            </Pressable>
            <Pressable style={styles.textBtn} onPress={() => setStep('menu')}>
              <Text style={styles.textBtnLabel}>Назад</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

function estimateMenuHeight(onionPinned: boolean, hasOtherPin: boolean): number {
  let rows = 4;
  if (onionPinned || hasOtherPin) rows += 1;
  return 36 + rows * 34 + 8;
}

function MenuRow({
  icon,
  label,
  tone = 'default',
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  tone?: 'default' | 'danger';
  onPress: () => void;
}) {
  const accent = tone === 'danger' ? '#ff6b6b' : '#ffeb3b';
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={17} color={accent} />
      <Text style={[styles.rowLabel, tone === 'danger' && styles.rowLabelDanger]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
    elevation: 40,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  popover: {
    position: 'absolute',
    backgroundColor: '#1a1a24',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#3a3a48',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 12,
  },
  title: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 6,
  },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  rowLabel: { flex: 1, color: '#eee', fontSize: 13, fontWeight: '500' },
  rowLabelDanger: { color: '#ff9e9e' },
  confirmHint: { color: '#888', fontSize: 11, paddingHorizontal: 4, marginBottom: 6 },
  skipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, marginBottom: 6 },
  skipLabel: { color: '#aaa', fontSize: 11, flex: 1 },
  dangerBtn: {
    backgroundColor: '#b71c1c',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    marginBottom: 4,
  },
  dangerBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  textBtn: { paddingVertical: 6, alignItems: 'center' },
  textBtnLabel: { color: '#888', fontSize: 12, fontWeight: '600' },
});
