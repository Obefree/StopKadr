import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
} from 'react-native';
import { EXPORT_FORMAT_LABELS, ExportFormat } from '../export/exportTypes';

type Props = {
  visible: boolean;
  busy: boolean;
  progress: number;
  progressLabel: string | null;
  onClose: () => void;
  onPick: (format: ExportFormat) => void;
};

export function ExportSheet({
  visible,
  busy,
  progress,
  progressLabel,
  onClose,
  onPick,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Экспорт</Text>
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color="#ffeb3b" size="large" />
              <Text style={styles.busyText}>
                {progressLabel ?? 'Сборка…'} {Math.round(progress * 100)}%
              </Text>
            </View>
          ) : (
            <>
              <Pressable style={styles.row} onPress={() => onPick('mp4')}>
                <Text style={styles.rowLabel}>{EXPORT_FORMAT_LABELS.mp4}</Text>
              </Pressable>
              <Pressable style={styles.row} onPress={() => onPick('gif')}>
                <Text style={styles.rowLabel}>{EXPORT_FORMAT_LABELS.gif}</Text>
              </Pressable>
            </>
          )}
          {!busy ? (
            <Pressable style={styles.cancel} onPress={onClose}>
              <Text style={styles.cancelText}>Отмена</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#1a1a24',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    paddingBottom: 28,
  },
  title: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 16 },
  row: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#333',
  },
  rowLabel: { color: '#ffeb3b', fontSize: 16, fontWeight: '600' },
  cancel: { marginTop: 16, alignItems: 'center' },
  cancelText: { color: '#aaa', fontSize: 16 },
  busy: { alignItems: 'center', paddingVertical: 24 },
  busyText: { color: '#ccc', marginTop: 12 },
});
