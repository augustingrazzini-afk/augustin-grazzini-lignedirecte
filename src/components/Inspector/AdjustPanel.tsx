import { neutralAdjust } from '../../core/catalog';
import type { Adjust, Clip } from '../../core/types';
import { patchAdjust, patchClip } from '../../store/actions';
import { Button } from '../ui/Button';
import { SliderRow, pct, signed } from '../ui/Controls';

const ROWS: { key: keyof Adjust; label: string; min: number }[] = [
  { key: 'brightness', label: 'Luminosité', min: -1 },
  { key: 'contrast', label: 'Contraste', min: -1 },
  { key: 'saturation', label: 'Saturation', min: -1 },
  { key: 'exposure', label: 'Exposition', min: -1 },
  { key: 'temperature', label: 'Température', min: -1 },
  { key: 'tint', label: 'Teinte', min: -1 },
  { key: 'sharpness', label: 'Netteté', min: 0 },
  { key: 'vignette', label: 'Vignette', min: 0 },
];

/** Réglages d'image du clip (partagé par l'onglet Ajustements et le panneau de propriétés). */
export function AdjustPanel({ clip }: { clip: Clip }) {
  const adj = { ...neutralAdjust(), ...clip.adjust };
  const dirty = ROWS.some((r) => adj[r.key] !== 0);
  return (
    <div>
      {ROWS.map((r) => (
        <SliderRow
          key={r.key}
          label={r.label}
          value={adj[r.key]}
          min={r.min}
          max={1}
          neutral={0}
          format={r.min === 0 ? pct : signed}
          onChange={(v) => patchAdjust(clip.id, { [r.key]: v })}
        />
      ))}
      <Button variant="subtle" size="sm" className="mt-2 w-full" disabled={!dirty} onClick={() => patchClip(clip.id, { adjust: undefined })}>
        Tout réinitialiser
      </Button>
    </div>
  );
}
