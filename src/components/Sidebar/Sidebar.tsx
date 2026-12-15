import clsx from 'clsx';
import { Blend, Captions, Film, Music, Palette, SlidersHorizontal, Sparkles, Sticker, Type, type LucideIcon } from 'lucide-react';
import { useUi, type SidebarTab } from '../../store/uiStore';
import { MediaPanel } from './MediaPanel';
import { AdjustSidebarPanel, CaptionsPanel, EffectsPanel, FiltersPanel, StickersPanel, TextPanel, TransitionsPanel } from './Panels';

export const TABS: { id: SidebarTab; label: string; icon: LucideIcon }[] = [
  { id: 'media', label: 'Médias', icon: Film },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'text', label: 'Texte', icon: Type },
  { id: 'stickers', label: 'Stickers', icon: Sticker },
  { id: 'effects', label: 'Effets', icon: Sparkles },
  { id: 'transitions', label: 'Transitions', icon: Blend },
  { id: 'filters', label: 'Filtres', icon: Palette },
  { id: 'adjust', label: 'Réglages', icon: SlidersHorizontal },
  { id: 'captions', label: 'Sous-titres', icon: Captions },
];

const PANELS: Record<SidebarTab, () => JSX.Element | null> = {
  media: () => <MediaPanel mode="visual" />,
  audio: () => <MediaPanel mode="audio" />,
  text: TextPanel,
  stickers: StickersPanel,
  effects: EffectsPanel,
  transitions: TransitionsPanel,
  filters: FiltersPanel,
  adjust: AdjustSidebarPanel,
  captions: CaptionsPanel,
};

export function SidebarPanel() {
  const Panel = PANELS[useUi((s) => s.sidebarTab)];
  return <Panel />;
}

/** Barre latérale desktop : rail d'onglets (icône + libellé) et panneau de contenu. */
export function Sidebar() {
  const tab = useUi((s) => s.sidebarTab);
  return (
    <aside className="flex w-[348px] shrink-0 border-r border-line bg-panel">
      <nav className="flex w-[68px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-line py-1.5" aria-label="Outils">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => useUi.getState().set({ sidebarTab: id })}
            aria-current={tab === id}
            className={clsx(
              'mx-1 flex flex-col items-center gap-1 rounded py-2 text-[10px] font-medium transition',
              tab === id ? 'bg-accent/10 text-accent' : 'text-mute hover:bg-white/5 hover:text-ink',
            )}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 p-3">
        <SidebarPanel />
      </div>
    </aside>
  );
}
