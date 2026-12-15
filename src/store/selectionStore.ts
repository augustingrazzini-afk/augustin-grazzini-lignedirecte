import { create } from 'zustand';

interface SelectionState {
  ids: string[];
  select(id: string, additive?: boolean): void;
  set(ids: string[]): void;
  clear(): void;
}

export const useSelection = create<SelectionState>((set, get) => ({
  ids: [],
  select(id, additive = false) {
    const cur = get().ids;
    if (!additive) return set({ ids: [id] });
    set({ ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  },
  set: (ids) => set({ ids }),
  clear: () => (get().ids.length ? set({ ids: [] }) : undefined),
}));
