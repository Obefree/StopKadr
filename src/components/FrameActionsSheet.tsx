import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { FrameItem } from '../models/types';

type Props = {
  visible: boolean;
  frame: FrameItem | null;
  onionPinnedHere: boolean;
  hasPinnedOnionElsewhere: boolean;
  initialConfirmDelete?: boolean;
  onClose: () => void;
  onOnion: () => void;
  onClearOnion: () => void;
  onDuplicate: () => void;
  onReshoot: () => void;
  onDelete: () => void;
};

type Step = 'menu' | 'confirm-delete';

export function FrameActionsSheet({
  visible,
  frame,
  onionPinnedHere,
  hasPinnedOnionElsewhere,
  initialConfirmDelete = false,
  onClose,
  onOnion,
  onClearOnion,
  onDuplicate,
  onReshoot,
  onDelete,
}: Props) {
  const [step, setStep] = useState<Step>('menu');

  useEffect(() => {
    if (visible) setStep(initialConfirmDelete ? 'confirm-delete' : 'menu');
  }, [visible, frame?.id, initialConfirmDelete]);

  if (!frame) return null;

  const close = () => {
    setStep('menu');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          {step === 'menu' ? (
            <>
              <Text style={styles.kicker}>Кадр</Text>
              <Text style={styles.title}>№ {frame.index}</Text>

              {onionPinnedHere ? (
                <MenuRow
                  icon="contrast-outline"
                  label="Снять просвет"
                  hint="Вернуть просвет к последнему кадру"
                  onPress={() => {
                    onClearOnion();
                    close();
                  }}
                />
              ) : (
                <MenuRow
                  icon="contrast-outline"
                  label="Просвет"
                  hint="Закрепить этот кадр для onion skin"
                  onPress={() => {
                    onOnion();
                    close();
                  }}
                />
              )}
              {hasPinnedOnionElsewhere && !onionPinnedHere ? (
                <MenuRow
                  icon="close-circle-outline"
                  label="Снять просвет"
                  hint="Сбросить закрепление"
                  onPress={() => {
                    onClearOnion();
                    close();
                  }}
                />
              ) : null}

              <View style={styles.divider} />

              <MenuRow
                icon="copy-outline"
                label="Дублировать"
                hint="Свайп вверх по кадру"
                onPress={() => {
                  onDuplicate();
                  close();
                }}
              />
              <MenuRow
                icon="camera-reverse-outline"
                label="Переснять"
                onPress={() => {
                  onReshoot();
                  close();
                }}
              />

              <View style={styles.divider} />

              <MenuRow
                icon="trash-outline"
                label="Удалить"
                hint="Свайп вниз по кадру"
                tone="danger"
                onPress={() => setStep('confirm-delete')}
              />

              <Pressable style={styles.cancelBtn} onPress={close}>
                <Text style={styles.cancelText}>Отмена</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.kicker}>Удаление</Text>
              <Text style={styles.title}>Кадр № {frame.index}?</Text>
              <Text style={styles.confirmBody}>Без восстановления. Остальные кадры сохранятся.</Text>

              <Pressable
                style={styles.dangerBtn}
                onPress={() => {
                  onDelete();
                  close();
                }}
              >
                <Text style={styles.dangerBtnText}>Удалить</Text>
              </Pressable>
              <Pressable
                style={styles.cancelBtn}
                onPress={() => setStep('menu')}
              >
                <Text style={styles.cancelText}>Назад</Text>
              </Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function MenuRow({
  icon,
  label,
  hint,
  tone = 'default',
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint?: string;
  tone?: 'default' | 'danger';
  onPress: () => void;
}) {
  const accent = tone === 'danger' ? '#ff6b6b' : '#ffeb3b';
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}
    >
      <View style={[styles.iconWrap, tone === 'danger' && styles.iconWrapDanger]}>
        <Ionicons name={icon} size={20} color={accent} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, tone === 'danger' && styles.rowLabelDanger]}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#555" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#14141c',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderColor: '#2a2a38',
  },
  kicker: {
    color: '#888',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  title: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 14,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#2e2e3a',
    marginVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  rowPressed: { opacity: 0.72 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#1e1e2a',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  iconWrapDanger: {
    backgroundColor: '#2a1518',
    borderColor: '#4a2028',
  },
  rowText: { flex: 1 },
  rowLabel: { color: '#f2f2f2', fontSize: 16, fontWeight: '600' },
  rowLabelDanger: { color: '#ff8a8a' },
  rowHint: { color: '#777', fontSize: 12, marginTop: 2 },
  cancelBtn: {
    marginTop: 10,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#1e1e2a',
  },
  cancelText: { color: '#aaa', fontSize: 16, fontWeight: '600' },
  confirmBody: {
    color: '#999',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 18,
  },
  dangerBtn: {
    backgroundColor: '#c62828',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  dangerBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
