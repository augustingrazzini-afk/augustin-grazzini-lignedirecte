import clsx from 'clsx';
import { Loader2, Settings2, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { goHome } from '../App';
import { importFiles, loadProjectMedia } from '../core/importMedia';
import { loadProject, saveProject } from '../core/storage';
import { useIsMobile } from '../hooks/useIsMobile';
import { useShortcuts } from '../hooks/useShortcuts';
import { useMedia } from '../store/mediaStore';
import { useProject } from '../store/projectStore';
import { useSelection } from '../store/selectionStore';
import { toast } from '../store/toastStore';
import { useUi } from '../store/uiStore';
import { ClipperDialog } from './ClipperDialog';
import { ExportDialog } from './ExportDialog';
import { Inspector, InspectorBody } from './Inspector/Inspector';
import { Preview } from './Preview';
import { Sidebar, SidebarPanel, TABS } from './Sidebar/Sidebar';
import { Timeline } from './Timeline/Timeline';
import { TopBar } from './TopBar';

const AUTOSAVE_MS = 600;

/** Charge le projet, puis l'enregistre automatiquement (avec délai) à chaque modification. */
function useProjectSession(projectId: string): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const p = await loadProject(projectId).catch(() => undefined);
      if (cancelled) return;
      if (!p) {
        toast.error('Projet introuvable.');
        goHome();
        return;
      }
      useProject.getState().load(p);
      await loadProjectMedia(p);
      if (!cancelled) setReady(true);
    })();

    const save = () => {
      const p = useProject.getState().project;
      if (!p) return;
      saveProject(p).then(
        () => useUi.getState().set({ saveState: 'saved' }),
        () => {
          useUi.getState().set({ saveState: 'error' });
          toast.error('Enregistrement automatique impossible (stockage plein ?).');
        },
      );
    };
    const unsub = useProject.subscribe((s, prev) => {
      if (!s.project || !prev.project || s.project === prev.project) return;
      useUi.getState().set({ saveState: 'saving' });
      clearTimeout(timer);
      timer = setTimeout(save, AUTOSAVE_MS);
    });
    const flush = () => {
      clearTimeout(timer);
      save();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      cancelled = true;
      unsub();
      window.removeEventListener('pagehide', flush);
      flush();
      useProject.getState().close();
      useSelection.getState().clear();
      useMedia.getState().clear();
      useUi.getState().set({ clipperMediaId: null, exportOpen: false });
    };
  }, [projectId]);
  return ready;
}

function MobileBar() {
  const open = useUi((s) => s.mobilePanel);
  const tab = useUi((s) => s.sidebarTab);
  const [props, setProps] = useState(false);
  const item = 'flex h-full w-16 shrink-0 flex-col items-center justify-center gap-1 text-[10px] font-medium transition';
  return (
    <>
      {(open || props) && (
        <div className="absolute inset-x-0 bottom-14 z-40 flex max-h-[55%] flex-col rounded-t-xl border-t border-line bg-panel shadow-2xl [animation:toast-in_150ms_ease-out]">
          <div className="flex items-center justify-between px-4 py-2.5">
            <span className="text-sm font-semibold">{props ? 'Propriétés' : TABS.find((t) => t.id === tab)?.label}</span>
            <button
              aria-label="Fermer le panneau"
              className="rounded p-1 text-mute hover:bg-white/10"
              onClick={() => {
                useUi.getState().set({ mobilePanel: false });
                setProps(false);
              }}
            >
              <X size={16} />
            </button>
          </div>
          <div className={clsx('min-h-[180px] flex-1 overflow-y-auto', !props && 'px-3 pb-3')}>{props ? <InspectorBody /> : <SidebarPanel />}</div>
        </div>
      )}
      <nav className="flex h-14 shrink-0 overflow-x-auto border-t border-line bg-panel" aria-label="Outils">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              setProps(false);
              useUi.getState().set({ sidebarTab: id, mobilePanel: !(open && tab === id) });
            }}
            className={clsx(item, open && !props && tab === id ? 'text-accent' : 'text-mute')}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
        <button
          onClick={() => {
            useUi.getState().set({ mobilePanel: false });
            setProps(!props);
          }}
          className={clsx(item, props ? 'text-accent' : 'text-mute')}
        >
          <Settings2 size={18} />
          Propriétés
        </button>
      </nav>
    </>
  );
}

export function Editor({ projectId }: { projectId: string }) {
  const ready = useProjectSession(projectId);
  const exportOpen = useUi((s) => s.exportOpen);
  const clipperMediaId = useUi((s) => s.clipperMediaId);
  const mobile = useIsMobile();
  const [timelineH, setTimelineH] = useState(300);
  const [dropping, setDropping] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useShortcuts();

  /** Poignée de redimensionnement entre l'aperçu et la timeline. */
  const resize = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const y0 = e.clientY;
    const h0 = timelineH;
    const max = (root.current?.clientHeight ?? 800) * 0.65;
    const move = (ev: globalThis.PointerEvent) => setTimelineH(Math.max(150, Math.min(max, h0 - (ev.clientY - y0))));
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  };

  if (!ready) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-mute">
        <Loader2 size={16} className="animate-spin" /> Ouverture du projet…
      </div>
    );
  }

  return (
    <div
      ref={root}
      className="relative flex h-full flex-col overflow-hidden"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDropping(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropping(false);
        void importFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <TopBar />
      {mobile ? (
        <>
          <div className="flex h-[40%] min-h-0 shrink-0">
            <Preview />
          </div>
          <div className="min-h-0 flex-1 border-t border-line">
            <Timeline />
          </div>
          <MobileBar />
        </>
      ) : (
        <>
          <div className="flex min-h-0 flex-1">
            <Sidebar />
            <Preview />
            <Inspector />
          </div>
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Redimensionner la timeline"
            onPointerDown={resize}
            className="h-[5px] shrink-0 cursor-row-resize border-t border-line bg-panel transition-colors hover:bg-accent/40"
          />
          <div className="shrink-0" style={{ height: timelineH }}>
            <Timeline />
          </div>
        </>
      )}
      {dropping && (
        <div className="pointer-events-none absolute inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/10 text-sm font-medium text-accent">
          Déposez vos fichiers pour les importer
        </div>
      )}
      {clipperMediaId && <ClipperDialog mediaId={clipperMediaId} onClose={() => useUi.getState().set({ clipperMediaId: null })} />}
      {exportOpen && <ExportDialog onClose={() => useUi.getState().set({ exportOpen: false })} />}
    </div>
  );
}
