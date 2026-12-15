import clsx from 'clsx';
import { Download, Loader2, Minus, Plus, Scissors, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzeActivity, highlightSegments, regularSegments, type Activity, type Segment } from '../core/clipping';
import { exportProject } from '../core/export';
import { coverScale, createProject, formatDuration, makeClip, mainTrack } from '../core/project';
import type { MediaAsset, Project } from '../core/types';
import { addSegmentToTimeline } from '../store/actions';
import { useMedia } from '../store/mediaStore';
import { useProject } from '../store/projectStore';
import { toast } from '../store/toastStore';
import { download } from './ExportDialog';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

type Mode = 'auto' | 'regular';

function Pills<T extends string | number>({ label, options, value, onChange, format }: { label: string; options: T[]; value: T; onChange(v: T): void; format(v: T): string }) {
  return (
    <div>
      <div className="mb-1.5 text-xs text-mute">{label}</div>
      <div className="flex gap-1.5">
        {options.map((o) => (
          <button
            key={String(o)}
            aria-pressed={value === o}
            onClick={() => onChange(o)}
            className={clsx(
              'h-8 flex-1 whitespace-nowrap rounded border px-1.5 text-xs font-medium transition',
              value === o ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-bg text-ink/80 hover:border-mute',
            )}
          >
            {format(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

function SegmentThumb({ asset, time }: { asset: MediaAsset; time: number }) {
  const url = useMedia((s) => s.resources[asset.id]?.thumbUrl);
  const t = asset.thumbs;
  if (!url || !t) return <div className="h-12 w-[27px] shrink-0 rounded-[3px] bg-panel2" />;
  const idx = Math.max(0, Math.min(t.count - 1, Math.floor(time / t.interval)));
  // Vignette 9:16 recadrée au centre, comme le sera le short.
  return (
    <div
      className="h-12 w-[27px] shrink-0 rounded-[3px] bg-black"
      style={{
        backgroundImage: `url(${url})`,
        backgroundSize: `${(t.count * 48 * t.tileW) / t.tileH}px 48px`,
        backgroundPosition: `${-(idx * 48 * t.tileW) / t.tileH - ((48 * t.tileW) / t.tileH - 27) / 2}px 0`,
      }}
    />
  );
}

/** Projet temporaire (non enregistré) contenant un seul extrait, au format vertical 9:16. */
function segmentProject(asset: MediaAsset, seg: Segment, fill: boolean, fps: number, background: string): Project {
  const p = createProject('clip', '9:16');
  const track = mainTrack(p);
  if (!track) throw new Error('piste principale absente');
  const clip = makeClip(asset, track.id, 0);
  clip.trimStart = seg.start;
  clip.duration = seg.duration;
  if (fill) clip.transform.scale = coverScale('9:16', asset);
  return { ...p, fps, background, media: [asset], clips: [clip] };
}

/**
 * Clipping : découpe une vidéo longue en plusieurs shorts verticaux.
 * « Moments forts » classe les passages par intensité sonore ; « Régulier » répartit les
 * extraits sur toute la durée. Chaque extrait peut être monté dans la timeline ou exporté en lot.
 */
export function ClipperDialog({ mediaId, onClose }: { mediaId: string; onClose(): void }) {
  const asset = useProject((s) => s.project?.media.find((m) => m.id === mediaId));
  const fps = useProject((s) => s.project?.fps ?? 30);
  const background = useProject((s) => s.project?.background ?? '#000000');
  const [len, setLen] = useState(30);
  const [count, setCount] = useState(5);
  const [mode, setMode] = useState<Mode>('auto');
  const [fill, setFill] = useState(true);
  const [quality, setQuality] = useState<720 | 1080>(1080);
  const [activity, setActivity] = useState<Activity | null | 'loading'>('loading');
  const [segments, setSegments] = useState<Segment[]>([]);
  const [checked, setChecked] = useState<boolean[]>([]);
  const [job, setJob] = useState<{ index: number; total: number; ratio: number } | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  // Analyse du son une seule fois à l'ouverture.
  useEffect(() => {
    let cancelled = false;
    const blob = useMedia.getState().resources[mediaId]?.blob;
    if (!blob) return setActivity(null);
    void analyzeActivity(blob).then((a) => {
      if (cancelled) return;
      setActivity(a);
      if (!a) setMode('regular');
    });
    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  const duration = asset?.duration ?? 0;
  const effLen = Math.min(len, duration);
  const computed = useMemo(() => {
    if (!duration || activity === 'loading') return [];
    return mode === 'auto' && activity ? highlightSegments(activity, duration, len, count) : regularSegments(duration, len, count);
  }, [activity, duration, len, count, mode]);
  useEffect(() => {
    setSegments(computed);
    setChecked(computed.map(() => true));
  }, [computed]);

  if (!asset) return null;
  const selected = segments.filter((_, i) => checked[i]);
  const busy = job !== null;

  const nudge = (i: number, d: number) =>
    setSegments((list) => list.map((s, k) => (k === i ? { ...s, start: Math.max(0, Math.min(duration - s.duration, s.start + d)) } : s)));

  const exportAll = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    const base = asset.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '_');
    try {
      for (let i = 0; i < selected.length; i++) {
        const seg = selected[i] as Segment;
        setJob({ index: i, total: selected.length, ratio: 0 });
        const r = await exportProject(
          segmentProject(asset, seg, fill, fps, background),
          { shortSide: quality, fps: fps === 60 ? 60 : 30 },
          (p) => setJob({ index: i, total: selected.length, ratio: p.ratio }),
          ctrl.signal,
        );
        download(r.blob, `${base}-clip-${i + 1}.mp4`);
      }
      toast.success(selected.length > 1 ? `${selected.length} clips exportés` : 'Clip exporté');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') toast.info('Export annulé');
      else toast.error(`Export échoué : ${e instanceof Error ? e.message : 'erreur inconnue'}`);
    } finally {
      setJob(null);
    }
  };

  return (
    <Dialog title={`Clipping — ${asset.name}`} onClose={onClose} locked={busy} wide>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Pills<number> label="Durée d’un clip" options={[15, 30, 60]} value={len} onChange={setLen} format={(v) => `${v} s`} />
        <Pills<number> label="Nombre" options={[3, 5, 8]} value={count} onChange={setCount} format={String} />
        <Pills<Mode>
          label="Sélection"
          options={['auto', 'regular'] as Mode[]}
          value={mode}
          onChange={(m) => (m === 'auto' && !activity ? toast.info('Pas de son exploitable : découpage régulier.') : setMode(m))}
          format={(m) => (m === 'auto' ? 'Moments forts' : 'Régulier')}
        />
        <Pills<string> label="Cadrage 9:16" options={['fill', 'fit']} value={fill ? 'fill' : 'fit'} onChange={(v) => setFill(v === 'fill')} format={(v) => (v === 'fill' ? 'Remplir' : 'Adapter')} />
      </div>

      {activity === 'loading' ? (
        <div className="flex h-40 items-center justify-center gap-2 text-sm text-mute">
          <Loader2 size={16} className="animate-spin" /> Analyse de la vidéo…
        </div>
      ) : (
        <ul className="mb-4 flex flex-col gap-1.5">
          {segments.map((s, i) => (
            <li key={i} className={clsx('flex items-center gap-3 rounded border px-2.5 py-2 transition', checked[i] ? 'border-line bg-bg' : 'border-line/50 opacity-50')}>
              <input
                type="checkbox"
                aria-label={`Inclure le clip ${i + 1}`}
                checked={checked[i] ?? false}
                disabled={busy}
                onChange={() => setChecked((c) => c.map((v, k) => (k === i ? !v : v)))}
                className="h-4 w-4 accent-[#22d3ee]"
              />
              <SegmentThumb asset={asset} time={s.start + s.duration / 2} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[13px] font-medium">
                  Clip {i + 1}
                  {mode === 'auto' && activity && (
                    <span className="flex items-center gap-1 text-[10px] font-normal text-accent" title="Intensité sonore relative">
                      <Sparkles size={10} /> {Math.round(s.score * 100)}%
                    </span>
                  )}
                </div>
                <div className="text-xs tabular-nums text-mute">
                  {formatDuration(s.start)} → {formatDuration(s.start + s.duration)} · {Math.round(s.duration)} s
                </div>
              </div>
              <div className="flex items-center">
                <Button size="icon" aria-label={`Avancer le début du clip ${i + 1} d’une seconde`} title="Début −1 s" disabled={busy} onClick={() => nudge(i, -1)}>
                  <Minus size={14} />
                </Button>
                <Button size="icon" aria-label={`Reculer le début du clip ${i + 1} d’une seconde`} title="Début +1 s" disabled={busy} onClick={() => nudge(i, 1)}>
                  <Plus size={14} />
                </Button>
              </div>
              <Button
                variant="subtle"
                size="sm"
                disabled={busy}
                title="Ajouter cet extrait à la timeline pour le retravailler"
                onClick={() => {
                  addSegmentToTimeline(asset.id, s.start, s.duration, fill);
                  toast.success(`Clip ${i + 1} ajouté à la timeline`);
                }}
              >
                <Scissors size={13} /> Monter
              </Button>
            </li>
          ))}
        </ul>
      )}

      {busy && job ? (
        <div>
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span>
              Export du clip {job.index + 1} / {job.total}…
            </span>
            <span className="tabular-nums text-accent">{Math.round(((job.index + job.ratio) / job.total) * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(((job.index + job.ratio) / job.total) * 100)}>
            <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${((job.index + job.ratio) / job.total) * 100}%` }} />
          </div>
          <div className="mt-4 flex justify-end">
            <Button variant="subtle" onClick={() => abort.current?.abort()}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-40">
            <Pills<720 | 1080> label="Qualité d’export" options={[720, 1080] as (720 | 1080)[]} value={quality} onChange={setQuality} format={(v) => `${v}p`} />
          </div>
          <div className="flex gap-2">
            <Button variant="subtle" onClick={onClose}>
              Fermer
            </Button>
            <Button variant="primary" disabled={!selected.length || activity === 'loading'} onClick={() => void exportAll()}>
              <Download size={15} /> Exporter {selected.length} clip{selected.length > 1 ? 's' : ''}
            </Button>
          </div>
        </div>
      )}
      {!busy && effLen < len && <p className="mt-3 text-xs text-mute">La vidéo est plus courte que la durée demandée : un seul clip de {Math.round(effLen)} s.</p>}
    </Dialog>
  );
}
