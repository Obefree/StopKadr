import * as FileSystem from 'expo-file-system/legacy';
import {
  FrameItem,
  StopMotionProject,
  defaultSettings,
  mergeProjectSettings,
  sanitizeProject,
  sortFrames,
} from '../models/types';
import { ensureFileUri } from '../utils/paths';

const ROOT = `${FileSystem.documentDirectory}StopKadr/Projects/`;

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function projectDir(id: string) {
  return `${ROOT}${id}/`;
}

function framesDir(id: string) {
  return `${projectDir(id)}frames/`;
}

function trashDir(id: string) {
  return `${framesDir(id)}.trash/`;
}

function frameTrashPath(projectId: string, frameId: string) {
  return `${trashDir(projectId)}${frameId}.jpg`;
}

function projectJsonPath(id: string) {
  return `${projectDir(id)}project.json`;
}

async function ensureRoot() {
  await FileSystem.makeDirectoryAsync(ROOT, { intermediates: true });
}

export async function loadProject(id: string): Promise<StopMotionProject | null> {
  const jsonPath = projectJsonPath(id);
  const info = await FileSystem.getInfoAsync(jsonPath);
  if (!info.exists) return null;
  const raw = await FileSystem.readAsStringAsync(jsonPath);
  const project = JSON.parse(raw) as StopMotionProject;
  return sanitizeProject(project);
}

export async function loadAllProjects(): Promise<StopMotionProject[]> {
  await ensureRoot();
  const entries = await FileSystem.readDirectoryAsync(ROOT).catch(() => [] as string[]);
  const projects: StopMotionProject[] = [];
  for (const id of entries) {
    const jsonPath = projectJsonPath(id);
    const info = await FileSystem.getInfoAsync(jsonPath);
    if (!info.exists) continue;
    const raw = await FileSystem.readAsStringAsync(jsonPath);
      const p = JSON.parse(raw) as StopMotionProject;
      projects.push(sanitizeProject(p));
  }
  return projects.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export async function saveProject(project: StopMotionProject): Promise<StopMotionProject> {
  const updated: StopMotionProject = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  await FileSystem.makeDirectoryAsync(framesDir(updated.id), { intermediates: true });
  await FileSystem.writeAsStringAsync(projectJsonPath(updated.id), JSON.stringify(updated, null, 2));
  return updated;
}

export async function createProject(title: string): Promise<StopMotionProject> {
  const trimmed = title.trim() || 'Untitled';
  const project: StopMotionProject = {
    id: newId(),
    title: trimmed,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    settings: defaultSettings(),
    frames: [],
  };
  await FileSystem.makeDirectoryAsync(projectDir(project.id), { intermediates: true });
  await FileSystem.makeDirectoryAsync(framesDir(project.id), { intermediates: true });
  return saveProject(project);
}

export async function deleteProject(project: StopMotionProject): Promise<void> {
  await FileSystem.deleteAsync(projectDir(project.id), { idempotent: true });
}

export function frameUri(projectId: string, imagePath: string): string {
  return `${framesDir(projectId)}${imagePath}`;
}

export async function addFrame(
  project: StopMotionProject,
  imageUri: string,
): Promise<StopMotionProject> {
  const nextIndex = (sortFrames(project).at(-1)?.index ?? 0) + 1;
  const fileName = `${String(nextIndex).padStart(6, '0')}.jpg`;
  const dest = frameUri(project.id, fileName);
  await FileSystem.copyAsync({ from: ensureFileUri(imageUri), to: dest });
  const frame: FrameItem = {
    id: newId(),
    index: nextIndex,
    imagePath: fileName,
    createdAt: new Date().toISOString(),
    holdFrames: 1,
  };
  return saveProject({ ...project, frames: [...project.frames, frame] });
}

export async function addFramesFromUris(
  project: StopMotionProject,
  imageUris: string[],
): Promise<StopMotionProject> {
  let current = project;
  for (const uri of imageUris) {
    current = await addFrame(current, uri);
  }
  return current;
}

export async function replaceLastFrame(
  project: StopMotionProject,
  imageUri: string,
): Promise<StopMotionProject> {
  const last = sortFrames(project).at(-1);
  if (!last) return addFrame(project, imageUri);
  return replaceFrame(project, last, imageUri);
}

export async function replaceFrame(
  project: StopMotionProject,
  frame: FrameItem,
  imageUri: string,
): Promise<StopMotionProject> {
  const dest = frameUri(project.id, frame.imagePath);
  await FileSystem.copyAsync({ from: ensureFileUri(imageUri), to: dest });
  return saveProject({
    ...project,
    frames: project.frames.map((f) =>
      f.id === frame.id ? { ...f, createdAt: new Date().toISOString() } : f,
    ),
  });
}

/** Удаление с возможностью отмены: файл в `.trash/`, не стирается с диска. */
export async function deleteFrame(
  project: StopMotionProject,
  frame: FrameItem,
): Promise<StopMotionProject> {
  const src = frameUri(project.id, frame.imagePath);
  const trash = frameTrashPath(project.id, frame.id);
  await FileSystem.makeDirectoryAsync(trashDir(project.id), { intermediates: true });
  const srcInfo = await FileSystem.getInfoAsync(src);
  if (srcInfo.exists) {
    const trashInfo = await FileSystem.getInfoAsync(trash);
    if (trashInfo.exists) await FileSystem.deleteAsync(trash, { idempotent: true });
    await FileSystem.moveAsync({ from: src, to: trash });
  }
  return saveProject({
    ...project,
    frames: project.frames.filter((f) => f.id !== frame.id),
  });
}

export async function restoreFrame(
  project: StopMotionProject,
  frame: FrameItem,
): Promise<StopMotionProject> {
  const dest = frameUri(project.id, frame.imagePath);
  const trash = frameTrashPath(project.id, frame.id);
  const trashInfo = await FileSystem.getInfoAsync(trash);
  if (trashInfo.exists) {
    const destInfo = await FileSystem.getInfoAsync(dest);
    if (destInfo.exists) await FileSystem.deleteAsync(dest, { idempotent: true });
    await FileSystem.moveAsync({ from: trash, to: dest });
  }
  if (project.frames.some((f) => f.id === frame.id)) {
    return saveProject(project);
  }
  const frames = [...project.frames, frame].sort((a, b) => a.index - b.index);
  return saveProject({ ...project, frames });
}

export async function deleteLastFrame(project: StopMotionProject): Promise<StopMotionProject> {
  const last = sortFrames(project).at(-1);
  if (!last) return project;
  return deleteFrame(project, last);
}

/** Копия кадра сразу после выбранного (сдвиг index). */
export async function duplicateFrameAfter(
  project: StopMotionProject,
  frame: FrameItem,
): Promise<StopMotionProject> {
  const sorted = sortFrames(project);
  const insertAfter = frame.index;
  const bumped = project.frames.map((f) =>
    f.index > insertAfter ? { ...f, index: f.index + 1 } : f,
  );
  const fileName = `f_${newId()}.jpg`;
  await FileSystem.copyAsync({
    from: frameUri(project.id, frame.imagePath),
    to: frameUri(project.id, fileName),
  });
  const copy: FrameItem = {
    id: newId(),
    index: insertAfter + 1,
    imagePath: fileName,
    createdAt: new Date().toISOString(),
    holdFrames: frame.holdFrames,
  };
  const frames = [...bumped, copy].sort((a, b) => a.index - b.index);
  return saveProject({ ...project, frames });
}

export function expandedFrameUris(project: StopMotionProject): string[] {
  const uris: string[] = [];
  for (const frame of sortFrames(project)) {
    const uri = frameUri(project.id, frame.imagePath);
    const count = Math.max(1, frame.holdFrames);
    for (let i = 0; i < count; i++) uris.push(uri);
  }
  return uris;
}
