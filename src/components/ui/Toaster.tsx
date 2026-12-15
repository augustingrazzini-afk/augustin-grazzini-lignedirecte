import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useToasts } from '../../store/toastStore';

const icons = { info: Info, success: CheckCircle2, error: AlertTriangle };

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed bottom-4 max-md:bottom-auto max-md:top-14 left-1/2 z-[200] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2">
      {toasts.map((t) => {
        const Icon = icons[t.kind];
        return (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            onClick={() => dismiss(t.id)}
            className={clsx(
              'pointer-events-auto flex cursor-pointer items-start gap-2.5 rounded-lg border bg-panel2 px-3.5 py-2.5 text-[13px] shadow-xl [animation:toast-in_150ms_ease-out]',
              t.kind === 'error' ? 'border-red-500/50' : t.kind === 'success' ? 'border-accent/40' : 'border-line',
            )}
          >
            <Icon size={16} className={clsx('mt-0.5 shrink-0', t.kind === 'error' ? 'text-red-400' : 'text-accent')} />
            <span className="leading-snug">{t.message}</span>
          </div>
        );
      })}
    </div>
  );
}
