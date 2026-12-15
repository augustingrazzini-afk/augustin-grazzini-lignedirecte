import { create } from 'zustand';

/** État de lecture exposé à l'UI. La source de vérité de l'horloge est core/playback.ts. */
interface PlaybackState {
  time: number;
  playing: boolean;
}

export const usePlayback = create<PlaybackState>(() => ({ time: 0, playing: false }));
