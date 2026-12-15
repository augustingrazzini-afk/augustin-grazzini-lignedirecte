import clsx from 'clsx';
import { Check, FileText, Loader2, Mic, Square, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CAPTION_LANGS, groupWords, parseSrt, transcribeProject, type CaptionProgress } from '../../core/captions';
import { CAPTION_PRESETS, EFFECTS, FILTERS, STICKERS, TEXT_PRESETS, TRANSITIONS, defaultText } from '../../core/catalog';
import { importFiles } from '../../core/importMedia';
import { engine } from '../../core/playback';
import { MAX_TRANSITION, clipType, mainTrack } from '../../core/project';
import { fontString } from '../../core/text';
import type { Clip, TextStyle } from '../../core/types';
import { addCaptions, addMediaToTimeline, addSticker, addText, patchClip, setTransition, toggleEffect, type CaptionSegment } from '../../store/actions';
import { usePlayback } from '../../store/playbackStore';
import { useProject } from '../../store/projectStore';
import { useSelection } from '../../store/selectionStore';
import { toast } from '../../store/toastStore';
import { useUi } from '../../store/uiStore';
import { AdjustPanel } from '../Inspector/AdjustPanel';
import { Button } from '../ui/Button';
import { Pills, SliderRow, pct } from '../ui/Controls';

const close = () => useUi.getState().set({ mobilePanel: false });

function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 shrink-0">
        <div className="text-sm font-semibold max-md:hidden">{title}</div>
        {hint && <p className="mt-0.5 text-[11px] leading-relaxed text-mute">{hint}</p>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-2 pr-0.5">{children}</div>
    </div>
  );
}

const tile = (on: boolean) =>
  clsx('flex h-14 items-center justify-center rounded border px-1.5 text-center text-xs font-medium transition', on ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-panel2 text-ink/85 hover:border-mute');

/** Clip visuel (vidéo ou image) sélectionné, cible des effets, filtres et réglages. */
function useVisualClip(): Clip | undefined {
  const project = useProject((s) => s.project);
  const ids = useSelection((s) => s.ids);
  if (!project || ids.length !== 1) return undefined;
  const clip = project.clips.find((c) => c.id === ids[0]);
  const type = clip ? clipType(project, clip) : null;
  return clip && (type === 'video' || type === 'image') ? clip : undefined;
}

const NeedClip = () => <p className="mb-3 rounded border border-line bg-bg px-3 py-2.5 text-xs leading-relaxed text-mute">Sélectionnez d’abord un clip vidéo ou image sur la timeline.</p>;

/* ---------- Texte ---------- */

function previewStyle(s: TextStyle): React.CSSProperties {
  return {
    font: fontString(s, 17),
    color: s.color,
    textTransform: s.uppercase ? 'uppercase' : undefined,
    letterSpacing: `${s.letterSpacing}em`,
    WebkitTextStroke: s.strokeWidth > 0 ? `${Math.max(1, s.strokeWidth * 14)}px ${s.strokeColor}` : undefined,
    paintOrder: 'stroke fill',
    textShadow: s.shadowBlur > 0 || s.shadowOffset > 0 ? `${s.shadowOffset * 17}px ${s.shadowOffset * 17}px ${s.shadowBlur * 14}px ${s.shadowColor}` : undefined,
    background: s.bgColor || undefined,
    padding: s.bgColor ? '2px 8px' : undefined,
    borderRadius: 4,
  };
}

export function TextPanel() {
  return (
    <Panel title="Texte" hint="Le texte est ajouté à la tête de lecture. Déplacez-le directement dans l’aperçu.">
      <Button
        variant="primary"
        className="mb-3 w-full"
        onClick={() => {
          addText();
          close();
        }}
      >
        Ajouter un texte
      </Button>
      <div className="grid grid-cols-2 gap-2">
        {TEXT_PRESETS.map((p) => {
          const s = { ...defaultText(), ...p.style };
          return (
            <button
              key={p.id}
              title={p.name}
              onClick={() => {
                addText({ ...p.style, content: p.name });
                close();
              }}
              className="flex h-[58px] items-center justify-center overflow-hidden rounded border border-line bg-[#101013] transition hover:border-accent"
            >
              <span className="whitespace-nowrap" style={previewStyle(s)}>
                {p.name}
              </span>
            </button>
          );
        })}
      </div>
    </Panel>
  );
}

/* ---------- Stickers ---------- */

export function StickersPanel() {
  return (
    <Panel title="Stickers" hint="Cliquez pour ajouter, puis redimensionnez dans l’aperçu.">
      <div className="grid grid-cols-5 gap-1.5 max-md:grid-cols-8">
        {STICKERS.map((e) => (
          <button
            key={e}
            aria-label={`Sticker ${e}`}
            onClick={() => {
              addSticker(e);
              close();
            }}
            className="flex aspect-square items-center justify-center rounded border border-transparent bg-panel2 text-2xl transition hover:scale-110 hover:border-accent"
          >
            {e}
          </button>
        ))}
      </div>
    </Panel>
  );
}

/* ---------- Effets ---------- */

export function EffectsPanel() {
  const clip = useVisualClip();
  return (
    <Panel title="Effets" hint="Plusieurs effets peuvent se cumuler. L’intensité se règle dans les propriétés du clip.">
      {!clip && <NeedClip />}
      <div className="grid grid-cols-2 gap-2">
        {EFFECTS.map((e) => {
          const on = !!clip?.effects.some((x) => x.type === e.id);
          return (
            <button key={e.id} disabled={!clip} aria-pressed={on} onClick={() => clip && toggleEffect(clip.id, e.id)} className={clsx(tile(on), 'disabled:opacity-40')}>
              {on && <Check size={13} className="mr-1 shrink-0" />}
              {e.name}
            </button>
          );
        })}
      </div>
    </Panel>
  );
}

/* ---------- Transitions ---------- */

export function TransitionsPanel() {
  const project = useProject((s) => s.project);
  const picked = useUi((s) => s.transitionClipId);
  const ids = useSelection((s) => s.ids);
  if (!project) return null;
  const main = mainTrack(project);
  const clips = project.clips.filter((c) => c.trackId === main?.id).sort((a, b) => a.start - b.start);
  // Cible : la jonction cliquée sur la timeline, sinon le clip sélectionné (transition vers le suivant).
  const idx = clips.findIndex((c) => c.id === (picked ?? ids[0]));
  const clip = idx >= 0 && idx < clips.length - 1 ? clips[idx] : undefined;
  const t = clip?.transition;
  return (
    <Panel title="Transitions" hint="Une transition relie deux clips qui se suivent sur la piste Vidéo.">
      {!clip ? (
        <p className="mb-3 rounded border border-line bg-bg px-3 py-2.5 text-xs leading-relaxed text-mute">
          {clips.length < 2 ? 'Placez au moins deux clips sur la piste Vidéo.' : 'Cliquez sur le losange entre deux clips, ou sélectionnez le clip qui précède la coupe.'}
        </p>
      ) : (
        <p className="mb-3 text-xs text-ink/80">
          Entre le clip {idx + 1} et le clip {idx + 2}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {TRANSITIONS.map((tr) => (
          <button
            key={tr.id}
            disabled={!clip}
            aria-pressed={t?.type === tr.id}
            onClick={() => clip && setTransition(clip.id, { type: tr.id, duration: t?.duration ?? 0.5 })}
            className={clsx(tile(t?.type === tr.id), 'disabled:opacity-40')}
          >
            {tr.name}
          </button>
        ))}
      </div>
      {clip && t && (
        <div className="mt-3">
          <SliderRow label="Durée" value={t.duration} min={0.1} max={MAX_TRANSITION} step={0.05} format={(n) => `${n.toFixed(1)} s`} onChange={(n) => setTransition(clip.id, { ...t, duration: n })} />
          <div className="mt-2 flex gap-2">
            <Button variant="subtle" size="sm" className="flex-1" onClick={() => setTransition(clip.id, undefined)}>
              <Trash2 size={13} /> Retirer
            </Button>
            <Button
              variant="subtle"
              size="sm"
              className="flex-1"
              title="Applique cette transition à toutes les coupes de la piste Vidéo"
              onClick={() => useProject.getState().update((p) => ({ ...p, clips: p.clips.map((c) => (clips.slice(0, -1).some((m) => m.id === c.id) ? { ...c, transition: { ...t } } : c)) }))}
            >
              Partout
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ---------- Filtres ---------- */

export function FiltersPanel() {
  const clip = useVisualClip();
  return (
    <Panel title="Filtres" hint="Un filtre par clip, d’intensité réglable.">
      {!clip && <NeedClip />}
      <div className="grid grid-cols-2 gap-2">
        <button disabled={!clip} aria-pressed={!!clip && !clip.filter} onClick={() => clip && patchClip(clip.id, { filter: undefined, filterAmount: undefined })} className={clsx(tile(!!clip && !clip.filter), 'disabled:opacity-40')}>
          Aucun
        </button>
        {FILTERS.map((f) => (
          <button key={f.id} disabled={!clip} aria-pressed={clip?.filter === f.id} onClick={() => clip && patchClip(clip.id, { filter: f.id, filterAmount: clip.filterAmount ?? 1 })} className={clsx(tile(clip?.filter === f.id), 'disabled:opacity-40')}>
            {f.name}
          </button>
        ))}
      </div>
      {clip?.filter && (
        <div className="mt-3">
          <SliderRow label="Intensité" value={clip.filterAmount ?? 1} min={0} max={1} format={pct} onChange={(n) => patchClip(clip.id, { filterAmount: n })} />
        </div>
      )}
    </Panel>
  );
}

/* ---------- Ajustements ---------- */

export function AdjustSidebarPanel() {
  const clip = useVisualClip();
  return <Panel title="Ajustements">{clip ? <AdjustPanel clip={clip} /> : <NeedClip />}</Panel>;
}

/* ---------- Sous-titres ---------- */

const STAGE: Record<CaptionProgress['stage'], string> = { audio: 'Préparation du son…', model: 'Téléchargement du modèle…', transcribe: 'Transcription en cours…' };

export function CaptionsPanel() {
  const [preset, setPreset] = useState('viral');
  const [lang, setLang] = useState('french');
  const [maxWords, setMaxWords] = useState(3);
  const [progress, setProgress] = useState<CaptionProgress | null>(null);
  const abort = useRef<AbortController | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const existing = useProject((s) => s.project?.clips.filter((c) => c.words).length ?? 0);
  useEffect(() => () => abort.current?.abort(), []);

  const style = () => CAPTION_PRESETS.find((p) => p.id === preset)?.style ?? {};
  const place = (segments: CaptionSegment[]) => {
    if (!segments.length) return toast.info('Aucune parole détectée.');
    addCaptions(segments, style());
    toast.success(`${segments.length} sous-titres ajoutés`);
    close();
  };

  const generate = async () => {
    const project = useProject.getState().project;
    if (!project) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setProgress({ stage: 'audio', ratio: 0 });
    try {
      const words = await transcribeProject(project, lang, setProgress, ctrl.signal);
      place(groupWords(words, maxWords));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') toast.info('Transcription annulée');
      else if (e instanceof Error && /fetch|network|load|Unauthorized|404/i.test(e.message)) toast.error('Impossible de télécharger le modèle de transcription. Vérifiez la connexion, ou importez un fichier .srt.');
      else toast.error(`Transcription échouée : ${e instanceof Error ? e.message : 'erreur inconnue'}`);
    } finally {
      setProgress(null);
    }
  };

  const restyle = () =>
    useProject.getState().update((p) => ({ ...p, clips: p.clips.map((c) => (c.words && c.text ? { ...c, text: { ...defaultText(), ...style(), content: c.text.content } } : c)) }));
  const clear = () => useProject.getState().update((p) => ({ ...p, clips: p.clips.filter((c) => !c.words) }));

  return (
    <Panel title="Sous-titres" hint="Transcription automatique faite sur votre appareil : le son n’est envoyé nulle part.">
      <div className="mb-1.5 text-xs text-mute">Style</div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {CAPTION_PRESETS.map((p) => {
          const s = { ...defaultText(), ...p.style };
          return (
            <button key={p.id} aria-pressed={preset === p.id} onClick={() => setPreset(p.id)} className={clsx('flex h-[52px] items-center justify-center overflow-hidden rounded border bg-[#101013] transition', preset === p.id ? 'border-accent' : 'border-line hover:border-mute')}>
              <span className="whitespace-nowrap" style={{ ...previewStyle(s), font: fontString(s, 14) }}>
                Mot <span style={{ color: s.highlightColor }}>actif</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mb-1.5 text-xs text-mute">Langue parlée</div>
      <select aria-label="Langue parlée" value={lang} onChange={(e) => setLang(e.target.value)} className="mb-3 h-8 w-full rounded border border-line bg-bg px-2 text-xs outline-none transition focus:border-accent">
        {CAPTION_LANGS.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <div className="mb-1.5 text-xs text-mute">Mots par ligne</div>
      <div className="mb-4">
        <Pills<number> options={[1, 2, 3, 4, 6]} value={maxWords} onChange={setMaxWords} />
      </div>

      {progress ? (
        <div className="rounded border border-line bg-bg p-3">
          <div className="mb-2 flex items-center gap-2 text-xs">
            <Loader2 size={13} className="animate-spin text-accent" />
            {STAGE[progress.stage]}
            {progress.stage === 'model' && <span className="ml-auto tabular-nums text-accent">{Math.round(progress.ratio * 100)}%</span>}
          </div>
          {progress.stage === 'model' && (
            <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-panel2">
              <div className="h-full bg-accent transition-[width]" style={{ width: `${progress.ratio * 100}%` }} />
            </div>
          )}
          <Button variant="subtle" size="sm" className="w-full" onClick={() => abort.current?.abort()}>
            Annuler
          </Button>
        </div>
      ) : (
        <>
          <Button variant="primary" className="w-full" onClick={() => void generate()}>
            <Wand2 size={15} /> Générer les sous-titres
          </Button>
          <p className="mt-1.5 text-[11px] leading-relaxed text-mute">Au premier usage, le modèle (environ 150 Mo) est téléchargé puis gardé en cache.</p>
          <input
            ref={file}
            type="file"
            hidden
            accept=".srt,.vtt,text/plain"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              void f.text().then((txt) => {
                const segs = parseSrt(txt);
                if (segs.length) place(segs);
                else toast.error('Ce fichier ne contient aucun sous-titre lisible (.srt ou .vtt attendu).');
              });
            }}
          />
          <Button variant="subtle" className="mt-3 w-full" onClick={() => file.current?.click()}>
            <FileText size={15} /> Importer un fichier .srt
          </Button>
        </>
      )}
      {existing > 0 && !progress && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 text-xs text-mute">{existing} sous-titres sur la timeline</div>
          <div className="flex gap-2">
            <Button variant="subtle" size="sm" className="flex-1" onClick={restyle}>
              Appliquer le style
            </Button>
            <Button variant="subtle" size="sm" className="flex-1" onClick={clear}>
              <Trash2 size={13} /> Tout retirer
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ---------- Voix off ---------- */

/** Enregistre le micro pendant que la timeline joue, puis pose la prise à l'endroit de départ. */
export function VoiceOver() {
  const [rec, setRec] = useState<{ recorder: MediaRecorder; at: number; since: number } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [rec]);
  useEffect(() => () => rec?.recorder.stream.getTracks().forEach((t) => t.stop()), [rec]);

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return toast.error('Micro inaccessible. Autorisez-le dans le navigateur pour enregistrer une voix off.');
    }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const at = usePlayback.getState().time;
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      engine.pause();
      const type = recorder.mimeType || 'audio/webm';
      const n = (useProject.getState().project?.media.filter((m) => m.name.startsWith('Voix off')).length ?? 0) + 1;
      const f = new File(chunks, `Voix off ${n}.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type });
      void importFiles([f], true).then((assets) => {
        const a = assets[0];
        if (!a) return toast.error('Enregistrement vide ou illisible.');
        addMediaToTimeline(a.id, { at });
        toast.success('Voix off ajoutée à la timeline');
      });
    };
    recorder.start();
    engine.play();
    setRec({ recorder, at, since: performance.now() });
  };
  const stop = () => {
    rec?.recorder.stop();
    setRec(null);
  };
  const secs = rec ? Math.floor((performance.now() - rec.since) / 1000) : 0;
  return (
    <button
      onClick={() => (rec ? stop() : void start())}
      aria-pressed={!!rec}
      className={clsx(
        'mb-3 flex h-9 shrink-0 items-center justify-center gap-2 rounded border text-xs font-semibold transition',
        rec ? 'border-red-500/60 bg-red-500/15 text-red-300' : 'border-line bg-panel2 text-ink/85 hover:border-mute',
      )}
    >
      {rec ? (
        <>
          <Square size={12} fill="currentColor" /> Arrêter ({Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')})
        </>
      ) : (
        <>
          <Mic size={14} /> Enregistrer une voix off
        </>
      )}
    </button>
  );
}
