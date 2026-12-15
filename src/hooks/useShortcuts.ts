import { useEffect } from 'react';
import { engine } from '../core/playback';
import { saveProject } from '../core/storage';
import { deleteSelected, duplicateSelected, splitAtPlayhead, toggleMarker } from '../store/actions';
import { usePlayback } from '../store/playbackStore';
import { useProject } from '../store/projectStore';
import { useSelection } from '../store/selectionStore';
import { toast } from '../store/toastStore';
import { useUi } from '../store/uiStore';

const isTyping = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) &&
  !(t instanceof HTMLInputElement && t.type === 'range');

/** Raccourcis clavier de l'éditeur. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || useUi.getState().exportOpen || useUi.getState().clipperMediaId) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const project = useProject.getState().project;
      if (!project) return;
      const frame = 1 / project.fps;
      const time = usePlayback.getState().time;
      const handled = (): void => e.preventDefault();

      if (e.code === 'Space') return handled(), engine.toggle();
      if (mod && key === 'z') return handled(), e.shiftKey ? useProject.getState().redo() : useProject.getState().undo();
      if (mod && key === 'y') return handled(), useProject.getState().redo();
      if ((mod && key === 'b') || (!mod && key === 's')) return handled(), void splitAtPlayhead();
      if (mod && key === 's') {
        handled();
        void saveProject(project).then(
          () => toast.success('Projet enregistré'),
          () => toast.error('Enregistrement impossible'),
        );
        return;
      }
      if (mod && key === 'd') return handled(), duplicateSelected();
      if (mod && key === 'e') return handled(), useUi.getState().set({ exportOpen: true });
      if (mod && key === 'a') return handled(), useSelection.getState().set(project.clips.map((c) => c.id));
      if (key === 'delete' || key === 'backspace') return handled(), deleteSelected();
      if (!mod && key === 'm') return handled(), toggleMarker();
      if (key === 'escape') return useSelection.getState().clear();
      if (key === 'arrowleft') return handled(), engine.seek(time - (e.shiftKey ? 1 : frame));
      if (key === 'arrowright') return handled(), engine.seek(time + (e.shiftKey ? 1 : frame));
      if (key === 'home') return handled(), engine.seek(0);
      if (key === 'end') return handled(), engine.seek(engine.duration);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
