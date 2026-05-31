import type { FrameItem } from '../models/types';

export const TIMELINE_PADDING = 12;

export type TimelineLayoutItem = {
  frame: FrameItem;
  left: number;
  width: number;
  center: number;
  /** Длительность в финальном ролике (сек). */
  durationSec: number;
};

export type TimelineSecondMark = {
  second: number;
  left: number;
};

export type TimelineLayout = {
  items: TimelineLayoutItem[];
  /** Пикселей на 1 секунду при текущем FPS. */
  pxPerSecond: number;
  contentWidth: number;
  totalSec: number;
  secondMarks: TimelineSecondMark[];
};

/**
 * Лента: ширина кадра = hold (сколько раз показывается), не зависит от FPS.
 * Шкала секунд: pxPerSecond = thumbW × fps — совпадает с Play и экспортом.
 *
 * N кадров (hold=1) при 12 FPS → 1 с на ленте и в воспроизведении.
 * Тот же проект при 24 FPS → те же миниатюры, 0.5 с, метка «1с» дальше конца ленты.
 */
export function buildTimelineLayout(
  frames: FrameItem[],
  fps: number,
  thumbW: number,
): TimelineLayout {
  const f = Number.isFinite(fps) && fps > 0 ? fps : 12;
  const unitW = Math.max(1, thumbW);
  const pxPerSecond = unitW * f;

  let x = TIMELINE_PADDING;
  const items: TimelineLayoutItem[] = [];

  for (const frame of frames) {
    const hold = Math.max(1, frame.holdFrames ?? 1);
    const durationSec = hold / f;
    const width = Math.round(hold * unitW);
    items.push({
      frame,
      left: x,
      width,
      center: x + width / 2,
      durationSec,
    });
    x += width;
  }

  const contentWidth = items.length > 0 ? x + TIMELINE_PADDING : TIMELINE_PADDING * 2;
  const totalSec = items.reduce((sum, it) => sum + it.durationSec, 0);
  const lastSecond = Math.max(0, Math.ceil(totalSec - 1e-6));
  const secondMarks: TimelineSecondMark[] = [];
  for (let sec = 0; sec <= lastSecond; sec++) {
    secondMarks.push({ second: sec, left: TIMELINE_PADDING + sec * pxPerSecond });
  }

  return { items, pxPerSecond, contentWidth, totalSec, secondMarks };
}

/** Длительность ролика в секундах (как Play / экспорт). */
export function projectDurationSec(frames: FrameItem[], fps: number): number {
  const f = Number.isFinite(fps) && fps > 0 ? fps : 12;
  let holdSum = 0;
  for (const frame of frames) {
    holdSum += Math.max(1, frame.holdFrames ?? 1);
  }
  return holdSum / f;
}
