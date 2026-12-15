import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose(): void;
  children: ReactNode;
  /** Empêche la fermeture (ex. pendant un export). */
  locked?: boolean;
  wide?: boolean;
}

export function Dialog({ title, onClose, children, locked, wide }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, locked]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 [animation:fade-in_150ms_ease-out]"
      onPointerDown={(e) => e.target === e.currentTarget && !locked && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[92vh] w-full flex-col ${wide ? 'max-w-2xl' : 'max-w-md'} rounded-xl border border-line bg-panel shadow-2xl [animation:pop-in_150ms_ease-out]`}>
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {!locked && (
            <button aria-label="Fermer" onClick={onClose} className="rounded p-1 text-mute transition hover:bg-white/10 hover:text-ink">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="min-h-0 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
