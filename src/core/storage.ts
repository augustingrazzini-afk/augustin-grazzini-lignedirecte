import { del, delMany, get, keys, set } from 'idb-keyval';
import type { Project, ProjectSummary } from './types';
import { summarize, uid } from './project';

/**
 * Persistance IndexedDB :
 *   project:<id> → Project (JSON)      media:<id> → Blob (fichier importé)
 *   thumb:<id>   → Blob (sprite JPEG)  wave:<id>  → Float32Array (pics audio)
 */
const K = {
  project: (id: string) => `project:${id}`,
  media: (id: string) => `media:${id}`,
  thumb: (id: string) => `thumb:${id}`,
  wave: (id: string) => `wave:${id}`,
};

export class StorageFullError extends Error {
  constructor() {
    super('Espace de stockage insuffisant dans le navigateur.');
  }
}

async function safeSet(key: string, value: unknown): Promise<void> {
  try {
    await set(key, value);
  } catch (e) {
    if (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'UnknownError')) throw new StorageFullError();
    throw e;
  }
}

export const saveProject = (p: Project): Promise<void> => safeSet(K.project(p.id), p);
export const loadProject = (id: string): Promise<Project | undefined> => get<Project>(K.project(id));

export async function listProjects(): Promise<ProjectSummary[]> {
  const all = await keys();
  const ids = all.filter((k): k is string => typeof k === 'string' && k.startsWith('project:'));
  const projects = await Promise.all(ids.map((k) => get<Project>(k)));
  return projects
    .filter((p): p is Project => !!p)
    .map(summarize)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProject(id: string): Promise<void> {
  // Les médias peuvent être partagés avec une copie ou un modèle : on ne retire que les orphelins.
  await del(K.project(id));
  await cleanupOrphans();
}

/** Copie un projet (les fichiers médias sont partagés, pas dupliqués). */
export async function copyProject(id: string, name: string, isTemplate: boolean): Promise<Project | null> {
  const p = await loadProject(id);
  if (!p) return null;
  const copy: Project = { ...structuredClone(p), id: uid(), name, isTemplate, createdAt: Date.now(), updatedAt: Date.now() };
  await saveProject(copy);
  return copy;
}

export const saveMediaBlob = (id: string, blob: Blob): Promise<void> => safeSet(K.media(id), blob);
export const loadMediaBlob = (id: string): Promise<Blob | undefined> => get<Blob>(K.media(id));
export const saveThumb = (id: string, blob: Blob): Promise<void> => safeSet(K.thumb(id), blob);
export const loadThumb = (id: string): Promise<Blob | undefined> => get<Blob>(K.thumb(id));
export const savePeaks = (id: string, peaks: Float32Array): Promise<void> => safeSet(K.wave(id), peaks);
export const loadPeaks = (id: string): Promise<Float32Array | undefined> => get<Float32Array>(K.wave(id));
export const deleteMedia = (id: string): Promise<void> => delMany([K.media(id), K.thumb(id), K.wave(id)]);

/** Supprime les fichiers qui ne sont plus référencés par aucun projet (médias retirés). */
export async function cleanupOrphans(): Promise<void> {
  const all = (await keys()).filter((k): k is string => typeof k === 'string');
  const projects = await Promise.all(all.filter((k) => k.startsWith('project:')).map((k) => get<Project>(k)));
  const used = new Set(projects.flatMap((p) => (p ? p.media.map((m) => m.id) : [])));
  const orphans = all.filter((k) => /^(media|thumb|wave):/.test(k) && !used.has(k.slice(k.indexOf(':') + 1)));
  if (orphans.length) await delMany(orphans);
}
