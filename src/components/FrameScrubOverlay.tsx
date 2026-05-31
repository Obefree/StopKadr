import React, { useRef } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

const SWIPE_X = 48;

type Props = {
  enabled: boolean;
  frameIndex: number;
  frameCount: number;
  onStep: (delta: -1 | 1) => void;
};

/** Горизонтальный свайп по превью: предыдущий / следующий кадр. */
export function FrameScrubOverlay({ enabled, frameIndex, frameCount, onStep }: Props) {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) =>
        enabledRef.current &&
        frameCount > 1 &&
        Math.abs(g.dx) > 12 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => true,
      onPanResponderRelease: (_, g) => {
        if (!enabledRef.current || frameCount < 2) return;
        if (g.dx > SWIPE_X) onStep(-1);
        else if (g.dx < -SWIPE_X) onStep(1);
      },
    }),
  ).current;

  if (!enabled || frameCount < 1) return null;

  return (
    <View style={styles.root} {...pan.panHandlers} pointerEvents="box-only">
      {frameCount > 1 ? (
        <View style={styles.hint} pointerEvents="none">
          <Text style={styles.hintText}>
            {frameIndex}/{frameCount} · свайп ← →
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
  },
  hint: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    left: '20%',
    right: '20%',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignItems: 'center',
  },
  hintText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '600',
  },
});
