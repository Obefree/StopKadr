import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type Props = {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
};

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function roundStep(v: number, step: number) {
  const p = step < 1 ? 10 : 1;
  return Math.round(v * p) / p;
}

function formatFps(v: number) {
  return v.toFixed(1);
}

export function FpsStepper({ value, min = 1, max = 60, step = 0.5, onChange }: Props) {
  const [text, setText] = useState(() => formatFps(value));
  const editing = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!editing.current) setText(formatFps(value));
  }, [value]);

  const apply = (next: number) => {
    const v = clamp(roundStep(next, step), min, max);
    onChange(v);
    setText(formatFps(v));
  };

  const commitText = () => {
    editing.current = false;
    const raw = text.trim().replace(',', '.');
    const n = parseFloat(raw);
    if (!Number.isFinite(n)) {
      setText(formatFps(valueRef.current));
      return;
    }
    apply(n);
  };

  return (
    <View style={styles.row}>
      <Text style={styles.tag}>FPS</Text>
      <Pressable
        style={styles.step}
        onPress={() => apply(valueRef.current - step)}
        hitSlop={6}
      >
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <TextInput
        style={styles.input}
        value={text}
        keyboardType="decimal-pad"
        selectTextOnFocus
        maxLength={5}
        onFocus={() => {
          editing.current = true;
        }}
        onChangeText={setText}
        onBlur={commitText}
        onSubmitEditing={commitText}
        returnKeyType="done"
      />
      <Pressable
        style={styles.step}
        onPress={() => apply(valueRef.current + step)}
        hitSlop={6}
      >
        <Text style={styles.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tag: { color: '#777', fontSize: 10, fontWeight: '700', width: 26 },
  step: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#252530',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: '#ffeb3b', fontSize: 16, fontWeight: '500', lineHeight: 18 },
  input: {
    minWidth: 40,
    width: 44,
    height: 26,
    paddingHorizontal: 4,
    paddingVertical: 0,
    borderRadius: 6,
    backgroundColor: '#14141c',
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#3a3a48',
  },
});
