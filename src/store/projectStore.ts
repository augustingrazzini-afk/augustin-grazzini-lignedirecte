import { create } from 'zustand';
import type { Project } from '../core/types';
import { migrate, packMain, pruneTracks } from '../core/project';

const HISTORY_LIMIT = 100;

/**
 * Store du projet + historique undo/redo par instantanés immuables.
 * Chaque mutation produit un nouvel objet Project (partage structurel), donc un
 * instantané ne coûte qu'une référence.
 *  - update(fn)                    : mutation atomique → 1 entrée d'historique
 *  - beginGesture()/endGesture()   : un glisser = N mutations transitoires → 1 seule entrée
 */
interface ProjectState {
  project: Project | null;
  past: Project[];
  future: Project[];
  gestureBase: Project | null;
  load(p: Project): void;
  close(): void;
  update(fn: (p: Project) => Project, opts?: { history?: boolean }): void;
  beginGesture(): void;
  endGesture(): void;
  undo(): void;
  redo(): void;
}

/** `prune` retire les pistes vides en trop — jamais pendant un glisser (la mise en page sauterait). */
const normalize = (p: Project, prune: boolean): Project => {
  const packed = packMain(p);
  return { ...(prune ? pruneTracks(packed) : packed), updatedAt: Date.now() };
};

export const useProject = create<ProjectState>((set, get) => ({
  project: null,
  past: [],
  future: [],
  gestureBase: null,
  load: (p) => set({ project: packMain(migrate(p)), past: [], future: [], gestureBase: null }),
  close: () => set({ project: null, past: [], future: [], gestureBase: null }),
  update(fn, opts) {
    const { project, past, gestureBase } = get();
    if (!project) return;
    const result = fn(project);
    if (result === project) return;
    const next = normalize(result, !gestureBase);
    // Pendant un geste, l'historique est écrit une seule fois dans endGesture().
    if (opts?.history === false || gestureBase) set({ project: next });
    else set({ project: next, past: [...past, project].slice(-HISTORY_LIMIT), future: [] });
  },
  beginGesture() {
    const { project, gestureBase } = get();
    if (project && !gestureBase) set({ gestureBase: project });
  },
  endGesture() {
    const { project, gestureBase, past } = get();
    if (!gestureBase) return;
    if (project && project !== gestureBase) set({ project: pruneTracks(project), gestureBase: null, past: [...past, gestureBase].slice(-HISTORY_LIMIT), future: [] });
    else set({ gestureBase: null });
  },
  undo() {
    const { project, past, future } = get();
    const prev = past[past.length - 1];
    if (!project || !prev) return;
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], gestureBase: null });
  },
  redo() {
    const { project, past, future } = get();
    const next = future[0];
    if (!project || !next) return;
    set({ project: next, past: [...past, project], future: future.slice(1), gestureBase: null });
  },
}));
