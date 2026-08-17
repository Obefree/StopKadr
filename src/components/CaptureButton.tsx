import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
  onPress: () => void;
  disabled?: boolean;
  capturing?: boolean;
  reshoot?: boolean;
  size?: 'compact' | 'normal' | 'large';
};

export function CaptureButton({
  onPress,
  disabled,
  capturing,
  reshoot,
  size = 'normal',
}: Props) {
  const dim = size === 'large' ? 76 : size === 'compact' ? 48 : 68;
  const inner = dim - (size === 'compact' ? 12 : 16);
  const border = size === 'compact' ? 3 : 4;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.outer,
        { width: dim, height: dim, borderRadius: dim / 2, borderWidth: border },
        disabled && styles.disabled,
      ]}
    >
      <View
        style={[
          styles.inner,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
          },
          capturing && styles.busy,
          reshoot && styles.reshoot,
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: { backgroundColor: '#fff' },
  busy: { backgroundColor: '#999' },
  reshoot: { backgroundColor: '#ffeb3b' },
  disabled: { opacity: 0.5 },
});
