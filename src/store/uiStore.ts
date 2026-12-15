import { create } from 'zustand';

export type SidebarTab = 'media' | 'audio' | 'text' | 'stickers' | 'effects' | 'transitions' | 'filters' | 'adjust' | 'captions';

export const MIN_PPS = 4;
export const MAX_PPS = 480;

interface UiState {
  /** Zoom de la timeline, en pixels par seconde. */
  pxPerSec: number;
  snapEnabled: boolean;
  /** Temps de la ligne guide d'aimantation affichée pendant un glisser. */
  snapLine: number | null;
  sidebarTab: SidebarTab;
  /** Sur mobile : panneau latéral ouvert en tiroir. */
  mobilePanel: boolean;
  exportOpen: boolean;
  saveState: 'saved' | 'saving' | 'error';
  /** Média ouvert dans l'outil de clipping (null = fermé). */
  clipperMediaId: string | null;
  /** Clip de la piste principale dont on édite la transition de sortie. */
  transitionClipId: string | null;
  setPxPerSec(v: number): void;
  set(patch: Partial<Pick<UiState, 'snapEnabled' | 'snapLine' | 'sidebarTab' | 'mobilePanel' | 'exportOpen' | 'saveState' | 'clipperMediaId' | 'transitionClipId'>>): void;
}

export const useUi = create<UiState>((set) => ({
  pxPerSec: 60,
  snapEnabled: true,
  snapLine: null,
  sidebarTab: 'media',
  mobilePanel: false,
  exportOpen: false,
  saveState: 'saved',
  clipperMediaId: null,
  transitionClipId: null,
  setPxPerSec: (v) => set({ pxPerSec: Math.min(MAX_PPS, Math.max(MIN_PPS, v)) }),
  set: (patch) => set(patch),
}));
