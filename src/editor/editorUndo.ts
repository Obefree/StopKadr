import type { FrameItem, StopMotionProject } from '../models/types';
import {
  deleteFrame,
  deleteLastFrame,
  restoreFrame,
} from '../store/projectStore';

export type UndoAction =
  | {
      kind: 'deleted-frame';
      frame: FrameItem;
      priorSelectedId: string | null;
      priorOnionPin: string | null | undefined;
    }
  | { kind: 'added-frame'; frameId: string }
  | { kind: 'duplicated-frame'; frame: FrameItem }
  | { kind: 'removed-import'; frameIds: string[] };

export type UndoResult = {
  project: StopMotionProject;
  selectedFrameId?: string | null;
};

export async function applyUndo(
  project: StopMotionProject,
  action: UndoAction,
): Promise<UndoResult> {
  switch (action.kind) {
    case 'deleted-frame': {
      const restored = await restoreFrame(project, action.frame);
      let next = restored;
      if (action.priorOnionPin) {
        next = {
          ...next,
          settings: { ...next.settings, onionSkinFrameId: action.priorOnionPin },
        };
      }
      return {
        project: next,
        selectedFrameId: action.priorSelectedId ?? action.frame.id,
      };
    }
    case 'added-frame': {
      const frame = project.frames.find((f) => f.id === action.frameId);
      if (!frame) return { project };
      const sorted = [...project.frames].sort((a, b) => a.index - b.index);
      const prev = sorted.filter((f) => f.id !== action.frameId).at(-1);
      const updated = await deleteFrame(project, frame);
      return {
        project: updated,
        selectedFrameId: prev?.id ?? null,
      };
    }
    case 'duplicated-frame': {
      const frame = project.frames.find((f) => f.id === action.frame.id);
      if (!frame) return { project };
      const updated = await deleteFrame(project, frame);
      const sorted = [...updated.frames].sort((a, b) => a.index - b.index);
      const pick = sorted.at(-1);
      return {
        project: updated,
        selectedFrameId: pick?.id ?? null,
      };
    }
    case 'removed-import': {
      let current = project;
      const ids = [...action.frameIds].reverse();
      for (const id of ids) {
        const frame = current.frames.find((f) => f.id === id);
        if (!frame) continue;
        current = await deleteFrame(current, frame);
      }
      const sorted = [...current.frames].sort((a, b) => a.index - b.index);
      return {
        project: current,
        selectedFrameId: sorted.at(-1)?.id ?? null,
      };
    }
    default:
      return { project };
  }
}

/** Отмена только последнего кадра (fallback). */
export async function undoLastFrame(project: StopMotionProject): Promise<UndoResult> {
  const last = [...project.frames].sort((a, b) => a.index - b.index).at(-1);
  if (!last) return { project };
  const updated = await deleteLastFrame(project);
  const sorted = [...updated.frames].sort((a, b) => a.index - b.index);
  return { project: updated, selectedFrameId: sorted.at(-1)?.id ?? null };
}
