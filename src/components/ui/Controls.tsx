import clsx from 'clsx';
import { Diamond, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { hasKeyframes } from '../../core/anim';
import type { Clip, KeyframeProp } from '../../core/types';
import { toggleKeyframe } from '../../store/actions';
import { usePlayback } from '../../store/playbackStore';
import { useProject } from '../../store/projectStore';

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-b border-line px-4 py-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-mute">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-3 text-xs">
      <span className="shrink-0 text-mute">{label}</span>
      <span className="min-w-0 tabular-nums">{children}</span>
    </div>
  );
}

/** Losange d'image clé : plein si une image clé existe sous la tête de lecture. */
export function KeyframeButton({ clip, prop }: { clip: Clip; prop: KeyframeProp }) {
  const local = usePlayback((s) => s.time) - clip.start;
  const here = clip.keyframes.some((k) => k.prop === prop && Math.abs(k.time - local) < 0.04);
  const any = hasKeyframes(clip, prop);
  return (
    <button
      aria-label={here ? 'Retirer l’image clé' : 'Ajouter une image clé'}
      aria-pressed={here}
      title={here ? 'Retirer l’image clé' : 'Ajouter une image clé à la tête de lecture'}
      onClick={() => toggleKeyframe(clip.id, prop)}
      className={clsx('rounded p-1 transition hover:bg-white/10', here ? 'text-yellow-300' : any ? 'text-yellow-300/60' : 'text-mute')}
    >
      <Diamond size={12} fill={here ? 'currentColor' : 'none'} />
    </button>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange(v: number): void;
  format?(v: number): string;
  /** Valeur neutre : affiche un bouton de remise à zéro quand la valeur s'en écarte. */
  neutral?: number;
  disabled?: boolean;
  keyframe?: { clip: Clip; prop: KeyframeProp };
}

/**
 * Curseur étiqueté. Un glisser est encadré par beginGesture/endGesture : il ne produit
 * qu'une seule entrée d'historique, quel que soit le nombre de valeurs intermédiaires.
 */
export function SliderRow({ label, value, min, max, step = 0.01, onChange, format, neutral, disabled, keyframe }: SliderProps) {
  const store = useProject.getState();
  return (
    <div className="flex h-8 items-center gap-2 text-xs">
      <span className="w-[78px] shrink-0 truncate text-mute" title={label}>
        {label}
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onPointerDown={() => store.beginGesture()}
        onPointerUp={() => store.endGesture()}
        onKeyDown={() => store.beginGesture()}
        onKeyUp={() => store.endGesture()}
        onBlur={() => store.endGesture()}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-w-0 flex-1 disabled:opacity-40"
      />
      <span className="w-10 shrink-0 text-right tabular-nums text-ink/80">{format ? format(value) : value.toFixed(2)}</span>
      {neutral !== undefined && (
        <button
          aria-label={`Réinitialiser ${label}`}
          title="Réinitialiser"
          onClick={() => onChange(neutral)}
          className={clsx('rounded p-1 text-mute transition hover:bg-white/10 hover:text-ink', Math.abs(value - neutral) < 1e-6 && 'invisible')}
        >
          <RotateCcw size={11} />
        </button>
      )}
      {keyframe && <KeyframeButton clip={keyframe.clip} prop={keyframe.prop} />}
    </div>
  );
}

export function Pills<T extends string | number>({ options, value, onChange, format, cols }: { options: readonly T[]; value: T | undefined; onChange(v: T): void; format?(v: T): string; cols?: number }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols ?? options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={String(o)}
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={clsx(
            'h-8 truncate rounded border px-1.5 text-[11px] font-medium transition',
            value === o ? 'border-accent bg-accent/10 text-accent' : 'border-line text-mute hover:border-mute hover:text-ink',
          )}
        >
          {format ? format(o) : String(o)}
        </button>
      ))}
    </div>
  );
}

export const pct = (v: number): string => `${Math.round(v * 100)}%`;
export const signed = (v: number): string => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`;
