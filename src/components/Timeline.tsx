import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  InteractionManager,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import type { FrameMenuAnchor } from './FrameActionsSheet';
import { FrameItem, StopMotionProject } from '../models/types';
import type { CameraRatio } from '../models/cameraTypes';
import { timelineThumbSize } from '../models/cameraTypes';
import { frameUri } from '../store/projectStore';
import { buildTimelineLayout, TIMELINE_PADDING } from '../utils/timelineLayout';

export const TIMELINE_SCALE_MIN = 0.3;
export const TIMELINE_SCALE_MAX = 3.8;
const MAX_SECOND_LABELS = 120;
const SWIPE_UP_Y = 36;
const SWIPE_DOWN_Y = 28;
const SWIPE_VELOCITY = 380;

export type TimelineFrameActions = {
  onSelect: (id: string) => void;
  onLongPress: (frame: FrameItem, anchor: FrameMenuAnchor) => void;
  onSwipeUp: (frame: FrameItem) => void;
  onSwipeDown: (frame: FrameItem, anchor: FrameMenuAnchor) => void;
};

type Props = TimelineFrameActions & {
  project: StopMotionProject;
  frames: FrameItem[];
  fps: number;
  cameraRatio: CameraRatio;
  selectedId: string | null;
  reshootId?: string | null;
  onionSkinFrameId?: string | null;
  thumbScale: number;
  onThumbScaleChange: (scale: number) => void;
};

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

function FrameThumb({
  project,
  frame,
  width,
  height,
  selected,
  reshoot,
  isOnionRef,
  actionsRef,
}: {
  project: StopMotionProject;
  frame: FrameItem;
  width: number;
  height: number;
  selected: boolean;
  reshoot: boolean;
  isOnionRef: boolean;
  actionsRef: React.MutableRefObject<TimelineFrameActions>;
}) {
  const uri = `${frameUri(project.id, frame.imagePath)}?v=${encodeURIComponent(frame.createdAt)}`;
  const rootRef = useRef<View>(null);

  const measureAnchor = (cb: (anchor: FrameMenuAnchor) => void) => {
    const node = rootRef.current;
    if (!node) return;
    InteractionManager.runAfterInteractions(() => {
      requestAnimationFrame(() => {
        node.measureInWindow((x, y, width, height) => {
          if (width > 0 && height > 0) cb({ x, y, width, height });
        });
      });
    });
  };

  const swipe = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.1,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        const actions = actionsRef.current;
        if (g.dy < -SWIPE_UP_Y || g.vy < -SWIPE_VELOCITY) {
          actions.onSwipeUp(frame);
          return;
        }
        if (g.dy > SWIPE_DOWN_Y || g.vy > SWIPE_VELOCITY) {
          measureAnchor((anchor) => actions.onSwipeDown(frame, anchor));
        }
      },
    }),
  ).current;

  return (
    <View ref={rootRef} style={{ width, height }} {...swipe.panHandlers}>
      <Pressable
        onPress={() => actionsRef.current.onSelect(frame.id)}
        onLongPress={() => {
          measureAnchor((anchor) => actionsRef.current.onLongPress(frame, anchor));
        }}
        delayLongPress={400}
        style={[
          styles.thumb,
          { width, height },
          selected && styles.selected,
          reshoot && styles.reshoot,
          isOnionRef && styles.onionRef,
        ]}
      >
        <Image
          key={frame.createdAt}
          source={{ uri }}
          style={styles.image}
          resizeMode="contain"
        />
        <Text style={styles.index}>{frame.index}</Text>
        {reshoot ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>↻</Text>
          </View>
        ) : null}
        {isOnionRef ? (
          <View style={[styles.badge, styles.onionBadge]}>
            <Text style={styles.badgeText}>◐</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

export function Timeline({
  project,
  frames,
  fps,
  cameraRatio,
  selectedId,
  reshootId,
  onionSkinFrameId,
  thumbScale,
  onThumbScaleChange,
  onSelect,
  onLongPress,
  onSwipeUp,
  onSwipeDown,
}: Props) {
  const baseThumb = useMemo(() => timelineThumbSize(cameraRatio, 72), [cameraRatio]);
  const thumbW = Math.max(1, Math.round(baseThumb.width * thumbScale));
  const thumbH = Math.max(1, Math.round(baseThumb.height * thumbScale));

  const layout = useMemo(
    () => buildTimelineLayout(frames, fps, thumbW),
    [frames, fps, thumbW],
  );

  const scaleBase = useRef(thumbScale);
  const thumbScaleLive = useRef(thumbScale);
  const scaleChangeRef = useRef(onThumbScaleChange);
  scaleChangeRef.current = onThumbScaleChange;

  useEffect(() => {
    thumbScaleLive.current = thumbScale;
  }, [thumbScale]);

  const scrollRef = useRef<ScrollView>(null);
  const [viewportW, setViewportW] = useState(0);
  const scrollXRef = useRef(0);
  const userScrollingRef = useRef(false);

  const applyScale = useCallback((next: number) => {
    scaleChangeRef.current(clamp(next, TIMELINE_SCALE_MIN, TIMELINE_SCALE_MAX));
  }, []);

  const pinch = useMemo(
    () =>
      Gesture.Pinch()
        .onBegin(() => {
          scaleBase.current = thumbScaleLive.current;
        })
        .onUpdate((e) => {
          const gain = 1.12;
          applyScale(scaleBase.current * Math.pow(Math.max(0.01, e.scale), gain));
        })
        .onEnd((e) => {
          const gain = 1.12;
          applyScale(scaleBase.current * Math.pow(Math.max(0.01, e.scale), gain));
        }),
    [applyScale],
  );

  const actionsRef = useRef<TimelineFrameActions>({
    onSelect,
    onLongPress,
    onSwipeUp,
    onSwipeDown,
  });
  actionsRef.current = { onSelect, onLongPress, onSwipeUp, onSwipeDown };

  const selectedItem = selectedId
    ? layout.items.find((it) => it.frame.id === selectedId)
    : undefined;
  const playheadLeft = selectedItem ? selectedItem.center : null;
  const rulerEndPx =
    layout.secondMarks.length > 0
      ? layout.secondMarks[layout.secondMarks.length - 1]!.left + TIMELINE_PADDING
      : layout.contentWidth;
  const trackContentW = Math.max(layout.contentWidth, rulerEndPx);
  const secondMarks = layout.secondMarks.slice(0, MAX_SECOND_LABELS);

  const scrollToSelected = useCallback(
    (animated: boolean) => {
      if (!selectedItem || viewportW < 1 || !scrollRef.current) return;
      const maxX = Math.max(0, trackContentW - viewportW);
      const targetX = clamp(selectedItem.center - viewportW / 2, 0, maxX);
      if (Math.abs(targetX - scrollXRef.current) < 4 && animated) return;
      scrollRef.current.scrollTo({ x: targetX, y: 0, animated });
    },
    [selectedItem, trackContentW, viewportW],
  );

  useEffect(() => {
    if (userScrollingRef.current) return;
    scrollToSelected(true);
  }, [selectedId, layout, thumbScale, trackContentW, scrollToSelected]);

  const onStripScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollXRef.current = e.nativeEvent.contentOffset.x;
  };

  const onScrollBeginDrag = () => {
    userScrollingRef.current = true;
  };

  const onScrollEndDrag = () => {
    userScrollingRef.current = false;
  };

  const onMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollXRef.current = e.nativeEvent.contentOffset.x;
    userScrollingRef.current = false;
  };

  return (
    <View style={styles.wrap}>
      <View
        style={styles.stripHit}
        onLayout={(e: LayoutChangeEvent) => setViewportW(e.nativeEvent.layout.width)}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={onStripScroll}
          scrollEventThrottle={16}
          onScrollBeginDrag={onScrollBeginDrag}
          onScrollEndDrag={onScrollEndDrag}
          onMomentumScrollEnd={onMomentumScrollEnd}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ width: trackContentW }}>
            <GestureDetector gesture={pinch}>
              <View style={[styles.rulerTrack, { width: trackContentW }]}>
                {layout.items.map((it) => (
                  <View
                    key={`f-${it.frame.id}`}
                    style={[
                      styles.tickFrame,
                      { left: it.left },
                      it.frame.id === selectedId && styles.tickFrameSelected,
                    ]}
                  />
                ))}
                {secondMarks.map((mark) => (
                  <React.Fragment key={`s-${mark.second}`}>
                    <View style={[styles.tickSecond, { left: mark.left }]} />
                    <Text style={[styles.secondLabel, { left: mark.left + 3 }]}>
                      {mark.second}с
                    </Text>
                  </React.Fragment>
                ))}
                {playheadLeft != null ? (
                  <View style={[styles.playhead, { left: playheadLeft - 1 }]} />
                ) : null}
              </View>
            </GestureDetector>

            <View style={[styles.list, { minHeight: thumbH }]}>
              {layout.items.map((it) => (
                <FrameThumb
                  key={it.frame.id}
                  project={project}
                  frame={it.frame}
                  width={it.width}
                  height={thumbH}
                  selected={it.frame.id === selectedId}
                  reshoot={it.frame.id === reshootId}
                  isOnionRef={Boolean(onionSkinFrameId && it.frame.id === onionSkinFrameId)}
                  actionsRef={actionsRef}
                />
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 4 },
  rulerTrack: {
    height: 22,
    marginBottom: 4,
    position: 'relative',
  },
  tickFrame: {
    position: 'absolute',
    bottom: 0,
    width: 1,
    height: 5,
    backgroundColor: '#555',
  },
  tickFrameSelected: {
    backgroundColor: '#888',
    height: 7,
  },
  tickSecond: {
    position: 'absolute',
    bottom: 0,
    width: 2,
    height: 14,
    marginLeft: -1,
    backgroundColor: '#ffeb3b',
    borderRadius: 1,
  },
  secondLabel: {
    position: 'absolute',
    top: 0,
    fontSize: 9,
    fontWeight: '700',
    color: '#ffeb3b',
  },
  playhead: {
    position: 'absolute',
    bottom: 0,
    width: 2,
    height: 18,
    marginLeft: -1,
    backgroundColor: '#ffeb3b',
    opacity: 0.85,
  },
  stripHit: {
    minHeight: 96,
    justifyContent: 'center',
  },
  list: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: TIMELINE_PADDING,
    paddingBottom: 4,
  },
  thumb: {
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: '#111',
  },
  selected: { borderColor: '#ffeb3b' },
  reshoot: { borderColor: '#ff9800' },
  onionRef: { borderColor: 'rgba(255,235,59,0.45)' },
  image: { width: '100%', height: '100%' },
  index: {
    position: 'absolute',
    left: 2,
    bottom: 2,
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 4,
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#ff9800',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  onionBadge: { backgroundColor: '#5c6bc0', right: undefined, left: 2 },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
});
