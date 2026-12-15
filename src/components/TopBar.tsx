import { Check, ChevronLeft, CloudOff, Loader2, Redo2, Undo2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { goHome } from '../App';
import { RATIOS } from '../core/project';
import type { Ratio } from '../core/types';
import { useProject } from '../store/projectStore';
import { useUi } from '../store/uiStore';
import { Logo } from './Logo';
import { Button } from './ui/Button';

export function TopBar() {
  const name = useProject((s) => s.project?.name ?? '');
  const ratio = useProject((s) => s.project?.ratio ?? '9:16');
  const canUndo = useProject((s) => s.past.length > 0);
  const canRedo = useProject((s) => s.future.length > 0);
  const saveState = useUi((s) => s.saveState);
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);

  const commit = () => {
    const v = draft.trim() || 'Projet sans titre';
    setDraft(v);
    if (v !== name) useProject.getState().update((p) => ({ ...p, name: v }), { history: false });
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-2 md:px-3">
      <Button size="icon" aria-label="Retour aux projets" title="Retour aux projets" onClick={goHome}>
        <ChevronLeft size={18} />
      </Button>
      <span className="hidden md:block">
        <Logo size={22} />
      </span>
      <input
        aria-label="Nom du projet"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="h-8 min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 text-sm font-medium outline-none transition hover:border-line focus:border-accent md:max-w-[260px] md:flex-none"
      />
      <span className="hidden items-center gap-1 text-[11px] text-mute md:flex" aria-live="polite">
        {saveState === 'saving' ? (
          <>
            <Loader2 size={12} className="animate-spin" /> Enregistrement…
          </>
        ) : saveState === 'error' ? (
          <>
            <CloudOff size={12} className="text-red-400" /> Non enregistré
          </>
        ) : (
          <>
            <Check size={12} /> Enregistré
          </>
        )}
      </span>
      <div className="flex-1 max-md:hidden" />
      <Button size="icon" aria-label="Annuler" title="Annuler (Ctrl+Z)" disabled={!canUndo} onClick={() => useProject.getState().undo()}>
        <Undo2 size={17} />
      </Button>
      <Button size="icon" aria-label="Rétablir" title="Rétablir (Ctrl+Maj+Z)" disabled={!canRedo} onClick={() => useProject.getState().redo()}>
        <Redo2 size={17} />
      </Button>
      <select
        aria-label="Format"
        title="Format du projet"
        value={ratio}
        onChange={(e) => useProject.getState().update((p) => ({ ...p, ratio: e.target.value as Ratio }))}
        className="h-8 rounded border border-line bg-panel2 px-2 text-xs font-medium outline-none transition hover:border-mute focus:border-accent"
      >
        {RATIOS.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <Button variant="primary" size="sm" className="h-8 px-3.5 text-[13px]" title="Exporter (Ctrl+E)" onClick={() => useUi.getState().set({ exportOpen: true })}>
        <Upload size={15} /> Exporter
      </Button>
    </header>
  );
}
