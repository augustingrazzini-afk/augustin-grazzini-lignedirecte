import clsx from 'clsx';
import { AlignCenter, AlignLeft, AlignRight, Italic, Rewind, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { kfValue } from '../../core/anim';
import { detectBeats, removeSilences } from '../../core/audioTools';
import { ANIMS_IN, ANIMS_LOOP, ANIMS_OUT, EFFECTS, FILTERS, FONTS, SPEED_CURVES, type AnimDef } from '../../core/catalog';
import { RATIOS, clipEnd, clipType, coverScale, findMedia, formatTimecode, projectDuration, ratioSize, type ClipType } from '../../core/project';
import type { Anim, Clip, MaskType, MediaAsset, Project } from '../../core/types';
import { detachAudio, patchClip, patchText, replaceMedia, setAnimatable, setEffectAmount, setSpeed, setTextContent, toggleEffect, toggleReverse } from '../../store/actions';
import { usePlayback } from '../../store/playbackStore';
import { useProject } from '../../store/projectStore';
import { useSelection } from '../../store/selectionStore';
import { RatioShape } from '../Home';
import { Button } from '../ui/Button';
import { Pills, Row, Section, SliderRow, pct } from '../ui/Controls';
import { AdjustPanel } from './AdjustPanel';

const KIND_LABEL: Record<ClipType, string> = { video: 'Vidéo', image: 'Image', audio: 'Audio', text: 'Texte' };
const input = 'h-7 w-full rounded border border-line bg-bg px-2 text-xs outline-none transition focus:border-accent';

function Color({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-xs text-mute">
      <input type="color" aria-label={label} value={value || '#000000'} onChange={(e) => onChange(e.target.value)} className="h-6 w-7 cursor-pointer rounded border border-line bg-transparent p-0" />
      {label}
    </label>
  );
}

function Toggle({ on, onClick, label, children }: { on: boolean; onClick(): void; label: string; children: ReactNode }) {
  return (
    <button
      aria-label={label}
      aria-pressed={on}
      title={label}
      onClick={onClick}
      className={clsx('flex h-7 min-w-7 items-center justify-center gap-1 rounded border px-1.5 text-[11px] font-medium transition', on ? 'border-accent bg-accent/10 text-accent' : 'border-line text-mute hover:border-mute hover:text-ink')}
    >
      {children}
    </button>
  );
}

/* ---------- Transformation ---------- */

function TransformSection({ clip }: { clip: Clip }) {
  const local = usePlayback((s) => s.time) - clip.start;
  const v = (prop: 'x' | 'y' | 'scale' | 'rotation' | 'opacity') => kfValue(clip, prop, local);
  return (
    <Section title="Transformation">
      <SliderRow label="Position X" value={v('x')} min={-1} max={1} step={0.005} neutral={0} format={(n) => `${Math.round(n * 100)}`} onChange={(n) => setAnimatable(clip.id, 'x', n)} keyframe={{ clip, prop: 'x' }} />
      <SliderRow label="Position Y" value={v('y')} min={-1} max={1} step={0.005} neutral={0} format={(n) => `${Math.round(n * 100)}`} onChange={(n) => setAnimatable(clip.id, 'y', n)} keyframe={{ clip, prop: 'y' }} />
      <SliderRow label="Échelle" value={v('scale')} min={0.1} max={4} neutral={1} format={pct} onChange={(n) => setAnimatable(clip.id, 'scale', n)} keyframe={{ clip, prop: 'scale' }} />
      <SliderRow label="Rotation" value={v('rotation')} min={-180} max={180} step={1} neutral={0} format={(n) => `${Math.round(n)}°`} onChange={(n) => setAnimatable(clip.id, 'rotation', n)} keyframe={{ clip, prop: 'rotation' }} />
      <SliderRow label="Opacité" value={v('opacity')} min={0} max={1} neutral={1} format={pct} onChange={(n) => setAnimatable(clip.id, 'opacity', n)} keyframe={{ clip, prop: 'opacity' }} />
    </Section>
  );
}

/* ---------- Onglet Vidéo ---------- */

const MASKS: { id: MaskType | 'none'; name: string }[] = [
  { id: 'none', name: 'Aucun' },
  { id: 'circle', name: 'Cercle' },
  { id: 'rect', name: 'Rectangle' },
  { id: 'line', name: 'Ligne' },
  { id: 'mirror', name: 'Miroir' },
];

function VideoTab({ clip, media, project }: { clip: Clip; media: MediaAsset; project: Project }) {
  const cover = coverScale(project.ratio, media);
  const filled = Math.abs(clip.transform.scale - cover) < 1e-3 && cover > 1.001;
  const others = project.media.filter((m) => m.kind !== 'audio' && m.id !== media.id);
  const filter = FILTERS.find((f) => f.id === clip.filter);
  return (
    <>
      <Section title={KIND_LABEL[media.kind]}>
        <div className="mb-1 truncate text-xs font-medium" title={media.name}>
          {media.name}
        </div>
        <Row label="Début → fin">
          {formatTimecode(clip.start)} → {formatTimecode(clipEnd(clip))}
        </Row>
        <Row label="Source">
          {media.width}×{media.height}
        </Row>
        {others.length > 0 && (
          <Row label="Remplacer">
            <select aria-label="Remplacer par un autre média" value="" onChange={(e) => e.target.value && replaceMedia(clip.id, e.target.value)} className={clsx(input, 'w-[150px]')}>
              <option value="">Choisir…</option>
              {others.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Row>
        )}
      </Section>
      {cover > 1.001 && (
        <Section title="Cadrage">
          <Pills options={['Adapter', 'Remplir'] as const} value={filled ? 'Remplir' : 'Adapter'} onChange={(o) => setAnimatable(clip.id, 'scale', o === 'Remplir' ? cover : 1)} />
        </Section>
      )}
      <TransformSection clip={clip} />
      <Section title="Masque">
        <Pills
          options={MASKS.map((m) => m.id)}
          cols={3}
          value={clip.mask?.type ?? 'none'}
          format={(id) => MASKS.find((m) => m.id === id)?.name ?? ''}
          onChange={(id) => patchClip(clip.id, { mask: id === 'none' ? undefined : { type: id, size: clip.mask?.size ?? 0.7, feather: clip.mask?.feather ?? 0.2, invert: clip.mask?.invert ?? false } })}
        />
        {clip.mask && (
          <div className="mt-2">
            <SliderRow label="Taille" value={clip.mask.size} min={0.05} max={1} format={pct} onChange={(n) => patchClip(clip.id, { mask: { ...(clip.mask as NonNullable<Clip['mask']>), size: n } })} />
            <SliderRow label="Contour" value={clip.mask.feather} min={0} max={1} format={pct} onChange={(n) => patchClip(clip.id, { mask: { ...(clip.mask as NonNullable<Clip['mask']>), feather: n } })} />
            <label className="mt-1 flex items-center gap-2 text-xs text-mute">
              <input type="checkbox" checked={clip.mask.invert} onChange={(e) => patchClip(clip.id, { mask: { ...(clip.mask as NonNullable<Clip['mask']>), invert: e.target.checked } })} className="accent-[#22d3ee]" />
              Inverser
            </label>
          </div>
        )}
      </Section>
      <Section title="Fond vert">
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={!!clip.chroma}
            onChange={(e) => patchClip(clip.id, { chroma: e.target.checked ? { color: '#00d000', tolerance: 0.35, softness: 0.25 } : undefined })}
            className="accent-[#22d3ee]"
          />
          Supprimer une couleur de fond
        </label>
        {clip.chroma && (
          <div className="mt-2">
            <Color label="Couleur à retirer" value={clip.chroma.color} onChange={(c) => patchClip(clip.id, { chroma: { ...(clip.chroma as NonNullable<Clip['chroma']>), color: c } }, false)} />
            <SliderRow label="Tolérance" value={clip.chroma.tolerance} min={0} max={1} format={pct} onChange={(n) => patchClip(clip.id, { chroma: { ...(clip.chroma as NonNullable<Clip['chroma']>), tolerance: n } })} />
            <SliderRow label="Douceur" value={clip.chroma.softness} min={0} max={1} format={pct} onChange={(n) => patchClip(clip.id, { chroma: { ...(clip.chroma as NonNullable<Clip['chroma']>), softness: n } })} />
          </div>
        )}
      </Section>
      {(clip.effects.length > 0 || filter) && (
        <Section title="Effets et filtre">
          {filter && (
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <SliderRow label={filter.name} value={clip.filterAmount ?? 1} min={0} max={1} format={pct} onChange={(n) => patchClip(clip.id, { filterAmount: n })} />
              </div>
              <button aria-label="Retirer le filtre" className="rounded p-1 text-mute hover:bg-white/10 hover:text-red-300" onClick={() => patchClip(clip.id, { filter: undefined, filterAmount: undefined })}>
                <Trash2 size={12} />
              </button>
            </div>
          )}
          {clip.effects.map((e) => (
            <div key={e.id} className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <SliderRow label={EFFECTS.find((x) => x.id === e.type)?.name ?? e.type} value={e.params.amount ?? 0.6} min={0.05} max={1} format={pct} onChange={(n) => setEffectAmount(clip.id, e.type, n)} />
              </div>
              <button aria-label="Retirer l’effet" className="rounded p-1 text-mute hover:bg-white/10 hover:text-red-300" onClick={() => toggleEffect(clip.id, e.type)}>
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </Section>
      )}
    </>
  );
}

/* ---------- Onglet Audio ---------- */

function AudioTab({ clip, type }: { clip: Clip; type: ClipType }) {
  const local = usePlayback((s) => s.time) - clip.start;
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Section title="Volume">
        <div className="flex items-center gap-1">
          <button
            aria-label={clip.muted ? 'Réactiver le son' : 'Couper le son'}
            aria-pressed={clip.muted}
            onClick={() => patchClip(clip.id, { muted: !clip.muted })}
            className={clsx('rounded p-1.5 transition hover:bg-white/10', clip.muted ? 'text-red-300' : 'text-ink/80')}
          >
            {clip.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <div className="min-w-0 flex-1">
            <SliderRow label="Volume" value={kfValue(clip, 'volume', local)} min={0} max={1} format={pct} disabled={clip.muted} onChange={(n) => setAnimatable(clip.id, 'volume', n)} keyframe={{ clip, prop: 'volume' }} />
          </div>
        </div>
        <SliderRow label="Fondu entrée" value={clip.fadeIn} min={0} max={Math.min(5, clip.duration / 2)} step={0.05} neutral={0} format={(n) => `${n.toFixed(1)} s`} onChange={(n) => patchClip(clip.id, { fadeIn: n })} />
        <SliderRow label="Fondu sortie" value={clip.fadeOut} min={0} max={Math.min(5, clip.duration / 2)} step={0.05} neutral={0} format={(n) => `${n.toFixed(1)} s`} onChange={(n) => patchClip(clip.id, { fadeOut: n })} />
      </Section>
      <Section title="Outils">
        <div className="flex flex-col gap-1.5">
          {type === 'video' && (
            <Button variant="subtle" size="sm" onClick={() => detachAudio(clip.id)}>
              Détacher l’audio
            </Button>
          )}
          <Button
            variant="subtle"
            size="sm"
            disabled={busy}
            title="Découpe le clip pour retirer les passages sans son (jump cut)"
            onClick={() => {
              setBusy(true);
              void removeSilences(clip.id).finally(() => setBusy(false));
            }}
          >
            {busy ? 'Analyse…' : 'Supprimer les silences'}
          </Button>
          <Button variant="subtle" size="sm" title="Place un marqueur aimanté sur chaque battement" onClick={() => void detectBeats(clip.id)}>
            Marquer les battements
          </Button>
        </div>
      </Section>
    </>
  );
}

/* ---------- Onglet Vitesse ---------- */

function SpeedTab({ clip }: { clip: Clip }) {
  // Curseur logarithmique : 0,1x → 10x avec 1x au milieu.
  const toSlider = (s: number) => Math.log10(s);
  return (
    <>
      <Section title="Vitesse">
        <SliderRow label="Vitesse" value={toSlider(clip.speed)} min={-1} max={1} step={0.01} neutral={0} format={(n) => `${Math.pow(10, n).toFixed(2)}x`} onChange={(n) => setSpeed(clip.id, Math.pow(10, n))} />
        <div className="mt-1.5">
          <Pills options={[0.25, 0.5, 1, 1.5, 2, 4] as const} value={[0.25, 0.5, 1, 1.5, 2, 4].find((s) => Math.abs(s - clip.speed) < 0.005) as 0.25 | undefined} format={(s) => `${s}x`} onChange={(s) => setSpeed(clip.id, s)} />
        </div>
        <Row label="Durée du clip">{formatTimecode(clip.duration)}</Row>
        <p className="mt-1 text-[11px] leading-relaxed text-mute">La hauteur du son est conservée à l’aperçu ; à l’export, elle suit la vitesse.</p>
      </Section>
      <Section title="Courbe de vitesse">
        <Pills
          options={['none', ...SPEED_CURVES.map((c) => c.id)]}
          cols={3}
          value={clip.speedCurve ?? 'none'}
          format={(id) => (id === 'none' ? 'Aucune' : (SPEED_CURVES.find((c) => c.id === id)?.name ?? id))}
          onChange={(id) => patchClip(clip.id, { speedCurve: id === 'none' ? undefined : id })}
        />
      </Section>
      <Section title="Sens de lecture">
        <Toggle on={clip.reversed} onClick={() => toggleReverse(clip.id)} label="Lire à l’envers">
          <Rewind size={13} /> Inversé
        </Toggle>
      </Section>
    </>
  );
}

/* ---------- Onglet Animation ---------- */

function AnimPicker({ title, list, value, max, isText, onChange }: { title: string; list: AnimDef[]; value: Anim | undefined; max: number; isText: boolean; onChange(a: Anim | undefined): void }) {
  const options = ['none', ...list.filter((a) => isText || !a.textOnly).map((a) => a.id)];
  return (
    <Section title={title}>
      <Pills
        options={options}
        cols={3}
        value={value?.type ?? 'none'}
        format={(id) => (id === 'none' ? 'Aucune' : (list.find((a) => a.id === id)?.name ?? id))}
        onChange={(id) => onChange(id === 'none' ? undefined : { type: id, duration: value?.duration ?? Math.min(0.5, max) })}
      />
      {value && <SliderRow label="Durée" value={value.duration} min={0.1} max={Math.max(0.2, max)} step={0.05} format={(n) => `${n.toFixed(1)} s`} onChange={(n) => onChange({ ...value, duration: n })} />}
    </Section>
  );
}

function AnimTab({ clip }: { clip: Clip }) {
  const isText = clip.kind === 'text';
  return (
    <>
      <AnimPicker title="Entrée" list={ANIMS_IN} value={clip.animIn} max={Math.min(3, clip.duration)} isText={isText} onChange={(a) => patchClip(clip.id, { animIn: a })} />
      <AnimPicker title="Sortie" list={ANIMS_OUT} value={clip.animOut} max={Math.min(3, clip.duration)} isText={isText} onChange={(a) => patchClip(clip.id, { animOut: a })} />
      <AnimPicker title="Boucle" list={ANIMS_LOOP} value={clip.animLoop} max={3} isText={isText} onChange={(a) => patchClip(clip.id, { animLoop: a ? { ...a, duration: clip.animLoop?.duration ?? 1 } : undefined })} />
    </>
  );
}

/* ---------- Onglet Texte ---------- */

function TextTab({ clip }: { clip: Clip }) {
  const t = clip.text;
  if (!t) return null;
  const set = (patch: Parameters<typeof patchText>[1], history = true) => patchText(clip.id, patch, history);
  return (
    <>
      <Section title={clip.words ? 'Sous-titre' : 'Texte'}>
        <textarea aria-label="Contenu du texte" value={t.content} onChange={(e) => setTextContent(clip.id, e.target.value)} rows={3} className="w-full resize-none rounded border border-line bg-bg px-2 py-1.5 text-sm outline-none transition focus:border-accent" />
        <div className="mt-2 grid grid-cols-[1fr_76px] gap-1.5">
          <select aria-label="Police" value={t.font} onChange={(e) => set({ font: e.target.value })} className={input} style={{ fontFamily: `"${t.font}"` }}>
            {FONTS.map((f) => (
              <option key={f} value={f}>
                {f.replace(' Variable', '')}
              </option>
            ))}
          </select>
          <select aria-label="Graisse" value={t.weight} onChange={(e) => set({ weight: Number(e.target.value) })} className={input}>
            {[400, 500, 600, 700, 800, 900].map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          <Toggle on={t.italic} onClick={() => set({ italic: !t.italic })} label="Italique">
            <Italic size={13} />
          </Toggle>
          <Toggle on={t.uppercase} onClick={() => set({ uppercase: !t.uppercase })} label="Majuscules">
            AA
          </Toggle>
          <div className="flex-1" />
          {(['left', 'center', 'right'] as const).map((a) => {
            const Icon = a === 'left' ? AlignLeft : a === 'center' ? AlignCenter : AlignRight;
            return (
              <Toggle key={a} on={t.align === a} onClick={() => set({ align: a })} label={`Aligner : ${a === 'left' ? 'gauche' : a === 'center' ? 'centre' : 'droite'}`}>
                <Icon size={13} />
              </Toggle>
            );
          })}
        </div>
        <div className="mt-1.5">
          <SliderRow label="Taille" value={t.size} min={0.015} max={0.3} step={0.001} format={(n) => `${Math.round(n * 1000)}`} onChange={(n) => set({ size: n })} />
          <SliderRow label="Interlettrage" value={t.letterSpacing} min={-0.05} max={0.5} neutral={0} format={(n) => n.toFixed(2)} onChange={(n) => set({ letterSpacing: n })} />
          <SliderRow label="Interligne" value={t.lineHeight} min={0.8} max={2} neutral={1.15} format={(n) => n.toFixed(2)} onChange={(n) => set({ lineHeight: n })} />
        </div>
      </Section>
      <Section title="Couleurs">
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <Color label="Texte" value={t.color} onChange={(c) => set({ color: c }, false)} />
          {clip.words && <Color label="Mot en cours" value={t.highlightColor} onChange={(c) => set({ highlightColor: c }, false)} />}
        </div>
      </Section>
      <Section title="Contour">
        <Color label="Couleur" value={t.strokeColor} onChange={(c) => set({ strokeColor: c }, false)} />
        <SliderRow label="Épaisseur" value={t.strokeWidth} min={0} max={0.3} neutral={0} format={(n) => `${Math.round(n * 100)}`} onChange={(n) => set({ strokeWidth: n })} />
      </Section>
      <Section title="Ombre">
        <Color label="Couleur" value={t.shadowColor} onChange={(c) => set({ shadowColor: c }, false)} />
        <SliderRow label="Flou" value={t.shadowBlur} min={0} max={1} neutral={0} format={pct} onChange={(n) => set({ shadowBlur: n })} />
        <SliderRow label="Décalage" value={t.shadowOffset} min={0} max={0.3} neutral={0} format={(n) => `${Math.round(n * 100)}`} onChange={(n) => set({ shadowOffset: n })} />
      </Section>
      <Section
        title="Fond"
        action={
          t.bgColor ? (
            <button className="text-[11px] text-mute hover:text-ink" onClick={() => set({ bgColor: '' })}>
              Retirer
            </button>
          ) : undefined
        }
      >
        <Color label={t.bgColor ? 'Couleur' : 'Ajouter un fond'} value={t.bgColor || '#000000'} onChange={(c) => set({ bgColor: c }, false)} />
        {t.bgColor && <SliderRow label="Opacité" value={t.bgOpacity} min={0.05} max={1} format={pct} onChange={(n) => set({ bgOpacity: n })} />}
      </Section>
    </>
  );
}

/* ---------- Clip sélectionné ---------- */

type Tab = 'video' | 'audio' | 'speed' | 'anim' | 'adjust' | 'text' | 'position';
const TAB_LABEL: Record<Tab, string> = { video: 'Vidéo', audio: 'Audio', speed: 'Vitesse', anim: 'Anim.', adjust: 'Réglages', text: 'Texte', position: 'Position' };

function ClipInspector({ clip, project }: { clip: Clip; project: Project }) {
  const type = clipType(project, clip);
  const media = findMedia(project, clip.mediaId);
  const tabs: Tab[] = type === 'text' ? ['text', 'anim', 'position'] : type === 'audio' ? ['audio', 'speed'] : type === 'image' ? ['video', 'anim', 'adjust'] : ['video', 'audio', 'speed', 'anim', 'adjust'];
  const [wanted, setTab] = useState<Tab>(tabs[0] as Tab);
  const tab = tabs.includes(wanted) ? wanted : (tabs[0] as Tab);
  if (!type) return null;
  return (
    <>
      <div className="sticky top-0 z-10 flex border-b border-line bg-panel" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={clsx('flex-1 border-b-2 px-1 py-2.5 text-[11px] font-medium transition', tab === t ? 'border-accent text-accent' : 'border-transparent text-mute hover:text-ink')}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>
      {tab === 'video' && media && <VideoTab clip={clip} media={media} project={project} />}
      {tab === 'audio' && <AudioTab clip={clip} type={type} />}
      {tab === 'speed' && <SpeedTab clip={clip} />}
      {tab === 'anim' && <AnimTab clip={clip} />}
      {tab === 'adjust' && (
        <Section title="Ajustements">
          <AdjustPanel clip={clip} />
        </Section>
      )}
      {tab === 'text' && <TextTab clip={clip} />}
      {tab === 'position' && <TransformSection clip={clip} />}
    </>
  );
}

/* ---------- Projet ---------- */

function ProjectInspector({ project }: { project: Project }) {
  const update = useProject.getState().update;
  const size = ratioSize(project.ratio, 1080);
  const images = project.media.filter((m) => m.kind === 'image');
  return (
    <>
      <Section title="Format">
        <div className="grid grid-cols-5 gap-1.5">
          {RATIOS.map((r) => (
            <button
              key={r}
              aria-pressed={project.ratio === r}
              onClick={() => update((p) => ({ ...p, ratio: r }))}
              className={clsx(
                'flex h-14 flex-col items-center justify-end gap-1 rounded border pb-1 text-[10px] font-medium transition',
                project.ratio === r ? 'border-accent bg-accent/10 text-accent' : 'border-line text-mute hover:border-mute hover:text-ink',
              )}
            >
              <span className="flex flex-1 items-center">
                <RatioShape ratio={r} size={22} active={project.ratio === r} />
              </span>
              {r}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Fond">
        <Pills
          options={['color', 'blur', 'image'] as const}
          value={project.bgMode}
          format={(m) => (m === 'color' ? 'Couleur' : m === 'blur' ? 'Flou' : 'Image')}
          onChange={(m) => update((p) => ({ ...p, bgMode: m, bgMediaId: m === 'image' ? (p.bgMediaId ?? images[0]?.id) : p.bgMediaId }))}
        />
        <div className="mt-2">
          {project.bgMode === 'color' && <Color label="Couleur de fond" value={project.background} onChange={(c) => update((p) => ({ ...p, background: c }), { history: false })} />}
          {project.bgMode === 'blur' && (
            <>
              <SliderRow label="Intensité" value={project.bgBlur} min={0.05} max={1} format={pct} onChange={(n) => update((p) => ({ ...p, bgBlur: n }))} />
              <p className="text-[11px] leading-relaxed text-mute">Le clip de la piste vidéo, flouté, remplit les bandes vides.</p>
            </>
          )}
          {project.bgMode === 'image' &&
            (images.length ? (
              <select aria-label="Image de fond" value={project.bgMediaId ?? ''} onChange={(e) => update((p) => ({ ...p, bgMediaId: e.target.value }))} className={input}>
                {images.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[11px] text-mute">Importez d’abord une image dans Médias.</p>
            ))}
        </div>
      </Section>
      <Section title="Projet">
        <Row label="Résolution">
          {size.width}×{size.height}
        </Row>
        <Row label="Images / s">
          <span className="flex gap-1">
            {[30, 60].map((f) => (
              <button
                key={f}
                aria-pressed={project.fps === f}
                onClick={() => update((p) => ({ ...p, fps: f }))}
                className={clsx('rounded px-2 py-0.5 transition', project.fps === f ? 'bg-accent/15 text-accent' : 'text-mute hover:bg-white/10')}
              >
                {f}
              </button>
            ))}
          </span>
        </Row>
        <Row label="Durée">{formatTimecode(projectDuration(project))}</Row>
        <Row label="Clips">{project.clips.length}</Row>
      </Section>
      <p className="px-4 py-3.5 text-[11px] leading-relaxed text-mute">Sélectionnez un clip sur la timeline ou dans l’aperçu pour modifier ses propriétés.</p>
    </>
  );
}

/** Panneau contextuel : propriétés du clip sélectionné, sinon réglages du projet. */
export function InspectorBody() {
  const project = useProject((s) => s.project);
  const ids = useSelection((s) => s.ids);
  if (!project) return null;
  if (ids.length > 1) return <p className="px-4 py-4 text-xs text-mute">{ids.length} clips sélectionnés.</p>;
  const clip = ids.length === 1 ? project.clips.find((c) => c.id === ids[0]) : undefined;
  return clip ? <ClipInspector key={clip.kind} clip={clip} project={project} /> : <ProjectInspector project={project} />;
}

export function Inspector() {
  return (
    <aside className="w-[292px] shrink-0 overflow-y-auto border-l border-line bg-panel" aria-label="Propriétés">
      <InspectorBody />
    </aside>
  );
}
