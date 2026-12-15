import type { TrackKind } from '../../core/types';

export const RULER_H = 26;
export const TRACK_H: Record<TrackKind, number> = { text: 34, main: 64, overlay: 50, audio: 44 };
export const headerWidth = (mobile: boolean): number => (mobile ? 44 : 104);
