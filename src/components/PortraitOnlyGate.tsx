import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePortraitLock } from '../hooks/usePortraitLock';

type Props = {
  children: React.ReactNode;
  /** Повторно запрашивать lock при смене размеров окна (Expo Go). */
  lock?: boolean;
};

/** Блокирует UI в landscape: в Expo Go lock часто не держит вёрстку. */
export function PortraitOnlyGate({ children, lock = true }: Props) {
  usePortraitLock(lock);
  const { width, height } = useWindowDimensions();
  const landscape = width > height + 12;

  if (landscape) {
    return (
      <View style={styles.block}>
        <Ionicons name="phone-portrait-outline" size={56} color="#ffeb3b" />
        <Text style={styles.title}>Держите телефон вертикально</Text>
        <Text style={styles.hint}>
          В горизонтальном положении область съёмки и кнопки съезжают — поверните устройство.
        </Text>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  block: {
    flex: 1,
    backgroundColor: '#0a0a0f',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    textAlign: 'center',
  },
  hint: {
    color: '#999',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center',
    lineHeight: 20,
  },
});
