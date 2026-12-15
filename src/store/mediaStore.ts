import { create } from 'zustand';

/** Ressources d'exécution (non sérialisées) associées à un média importé. */
export interface MediaResource {
  blob: Blob;
  url: string;
  thumbUrl?: string;
  peaks?: Float32Array;
}

interface MediaState {
  resources: Record<string, MediaResource>;
  importing: number;
  put(id: string, r: MediaResource): void;
  remove(id: string): void;
  clear(): void;
}

const revoke = (r: MediaResource) => {
  URL.revokeObjectURL(r.url);
  if (r.thumbUrl) URL.revokeObjectURL(r.thumbUrl);
};

export const useMedia = create<MediaState>((set, get) => ({
  resources: {},
  importing: 0,
  put: (id, r) => set({ resources: { ...get().resources, [id]: r } }),
  remove(id) {
    const { [id]: gone, ...rest } = get().resources;
    if (gone) revoke(gone);
    set({ resources: rest });
  },
  clear() {
    Object.values(get().resources).forEach(revoke);
    set({ resources: {} });
  },
}));
