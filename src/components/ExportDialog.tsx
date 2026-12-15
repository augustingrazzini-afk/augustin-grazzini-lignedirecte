import clsx from 'clsx';
import { CheckCircle2, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { exportProject, type ExportOptions } from '../core/export';
import { videoBitrate } from '../core/export/webcodecs';
import { formatDuration, formatTimecode, projectDuration, ratioSize } from '../core/project';
import { usePlayback } from '../store/playbackStore';
import { useProject } from '../store/projectStore';
import { toast } from '../store/toastStore';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function Choice<T extends number | string>({ label, options, value, onChange, format, cols = 2 }: { label: string; options: T[]; value: T; onChange(v: T): void; format(v: T): string; cols?: number }) {
  return (
    <div className="mb-4">
      <div className="mb-1.5 text-xs text-mute">{label}</div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button
            key={o}
            aria-pressed={value === o}
            onClick={() => onChange(o)}
            className={clsx('h-9 rounded border text-sm font-medium transition', value === o ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-bg text-ink/80 hover:border-mute')}
          >
            {format(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

type Format = 'mp4' | 'gif' | 'mp3' | 'wav' | 'png';
const FORMAT_LABEL: Record<Format, string> = { mp4: 'Vidéo MP4', gif: 'GIF', mp3: 'MP3', wav: 'WAV', png: 'Image' };
interface Progress {
  label: string;
  ratio: number | null;
  etaSec: number | null;
  note: string;
}
interface Result {
  blob: Blob;
  name: string;
  detail: string;
}

export function ExportDialog({ onClose }: { onClose(): void }) {
  const project = useProject((s) => s.project);
  const [format, setFormat] = useState<Format>('mp4');
  const [opts, setOpts] = useState<ExportOptions>({ shortSide: 1080, fps: project?.fps === 60 ? 60 : 30 });
  const [customRate, setCustomRate] = useState(false);
  const [mbps, setMbps] = useState(10);
  const [gif, setGif] = useState({ shortSide: 360, fps: 12 });
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  if (!project) return null;
  const duration = projectDuration(project);
  const size = ratioSize(project.ratio, opts.shortSide);
  const base = project.name.replace(/[\\/:*?"<>|]+/g, '_');
  const running = progress !== null && result === null;
  const autoMbps = videoBitrate(size.width, size.height, opts.fps) / 1e6;
  const rate = customRate ? mbps : autoMbps;

  const start = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setProgress({ label: 'Préparation…', ratio: null, etaSec: null, note: '' });
    try {
      let r: Result;
      if (format === 'mp4') {
        const out = await exportProject(
          project,
          { ...opts, bitrateMbps: customRate ? mbps : undefined },
          (p) => setProgress({ label: p.phase === 'audio' ? 'Mixage audio…' : p.phase === 'video' ? 'Rendu des images…' : 'Finalisation…', ratio: p.ratio, etaSec: p.etaSec, note: p.engine === 'webcodecs' ? 'Encodage rapide' : 'FFmpeg (plus lent)' }),
          ctrl.signal,
        );
        r = { blob: out.blob, name: `${base}.mp4`, detail: `${out.width}×${out.height} · ${opts.fps} i/s · H.264${out.audioCodec ? ` + ${out.audioCodec.toUpperCase()}` : ''}` };
      } else {
        // FFmpeg n'est chargé que pour ces formats annexes.
        const extras = await import('../core/export/extras');
        if (format === 'png') {
          const time = Math.min(usePlayback.getState().time, Math.max(0, duration - 1e-3));
          r = { blob: await extras.exportStill(project, time, opts.shortSide), name: `${base}.png`, detail: `${size.width}×${size.height} · image à ${formatTimecode(time)}` };
        } else if (format === 'gif') {
          const g = ratioSize(project.ratio, gif.shortSide);
          const blob = await extras.exportGif(project, gif, (ratio) => setProgress({ label: ratio < 0.85 ? 'Rendu des images…' : 'Création du GIF…', ratio, etaSec: null, note: '' }), ctrl.signal);
          r = { blob, name: `${base}.gif`, detail: `${g.width}×${g.height} · ${gif.fps} i/s` };
        } else {
          setProgress({ label: 'Mixage audio…', ratio: null, etaSec: null, note: '' });
          r = { blob: await extras.exportAudio(project, format, ctrl.signal), name: `${base}.${format}`, detail: format === 'mp3' ? 'MP3 192 kb/s' : 'WAV 48 kHz, 16 bits' };
        }
      }
      setResult(r);
      download(r.blob, r.name);
      toast.success('Export terminé');
    } catch (e) {
      setProgress(null);
      if (ctrl.signal.aborted) toast.info('Export annulé');
      else if (e instanceof RangeError || (e instanceof Error && /memory|allocation/i.test(e.message))) toast.error('Mémoire insuffisante pour cet export. Essayez une résolution plus basse.');
      else toast.error(`Export échoué : ${e instanceof Error ? e.message : 'erreur inconnue'}`);
    }
  };

  const gifDuration = Math.min(duration, 20);
  const summary =
    format === 'mp4'
      ? `MP4 (H.264 + AAC) · ${size.width}×${size.height} · ${formatDuration(duration)} · environ ${Math.max(0.1, ((rate + 0.19) * duration) / 8).toFixed(1)} Mo`
      : format === 'gif'
        ? `GIF animé, sans son · ${formatDuration(gifDuration)}${duration > 20 ? ' (limité aux 20 premières secondes)' : ''}`
        : format === 'png'
          ? `Image PNG de l’instant affiché · ${size.width}×${size.height}`
          : `Son du montage seul · ${formatDuration(duration)}`;

  return (
    <Dialog title="Exporter" onClose={onClose} locked={running}>
      {result ? (
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <CheckCircle2 size={36} className="text-accent" />
          <div className="text-sm font-medium">Fichier prêt</div>
          <div className="text-xs text-mute">
            {result.detail} · {result.blob.size > 1e6 ? `${(result.blob.size / 1e6).toFixed(1)} Mo` : `${Math.max(1, Math.round(result.blob.size / 1e3))} Ko`}
          </div>
          <div className="mt-2 flex gap-2">
            <Button variant="subtle" onClick={onClose}>
              Fermer
            </Button>
            <Button variant="primary" onClick={() => download(result.blob, result.name)}>
              <Download size={15} /> Télécharger à nouveau
            </Button>
          </div>
        </div>
      ) : running && progress ? (
        <div className="py-1">
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span>{progress.label}</span>
            {progress.ratio !== null && <span className="tabular-nums text-accent">{Math.round(progress.ratio * 100)}%</span>}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-bg" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.ratio === null ? undefined : Math.round(progress.ratio * 100)}>
            <div className={clsx('h-full rounded-full bg-accent transition-[width] duration-200', progress.ratio === null && 'w-1/3 animate-pulse')} style={progress.ratio === null ? undefined : { width: `${progress.ratio * 100}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-mute">
            <span>{progress.etaSec === null ? ' ' : `Temps restant : environ ${formatDuration(Math.max(1, progress.etaSec))}`}</span>
            <span>{progress.note}</span>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-mute">Gardez cet onglet au premier plan pendant l’export.</p>
          <div className="mt-4 flex justify-end">
            <Button variant="subtle" onClick={() => abort.current?.abort()}>
              Annuler
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Choice<Format> label="Format" cols={5} options={['mp4', 'gif', 'mp3', 'wav', 'png'] as Format[]} value={format} onChange={setFormat} format={(f) => FORMAT_LABEL[f]} />
          {(format === 'mp4' || format === 'png') && (
            <Choice label="Résolution" cols={3} options={[720, 1080, 2160] as ExportOptions['shortSide'][]} value={opts.shortSide} onChange={(v) => setOpts({ ...opts, shortSide: v })} format={(v) => (v === 2160 ? '4K' : `${v}p`)} />
          )}
          {format === 'mp4' && (
            <>
              <Choice label="Images par seconde" options={[30, 60] as (30 | 60)[]} value={opts.fps} onChange={(v) => setOpts({ ...opts, fps: v })} format={(v) => `${v} i/s`} />
              <div className="mb-4">
                <div className="mb-1.5 flex items-center justify-between text-xs text-mute">
                  <span>Débit vidéo</span>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={customRate} onChange={(e) => (setCustomRate(e.target.checked), setMbps(Math.round(autoMbps)))} className="accent-[#22d3ee]" />
                    Personnalisé
                  </label>
                </div>
                {customRate ? (
                  <div className="flex items-center gap-3">
                    <input type="range" aria-label="Débit vidéo" min={1} max={80} step={1} value={mbps} onChange={(e) => setMbps(Number(e.target.value))} className="flex-1" />
                    <span className="w-16 text-right text-xs tabular-nums">{mbps} Mb/s</span>
                  </div>
                ) : (
                  <div className="text-xs text-ink/80">Automatique · {autoMbps.toFixed(1)} Mb/s</div>
                )}
              </div>
            </>
          )}
          {format === 'gif' && (
            <>
              <Choice label="Taille" cols={3} options={[240, 360, 480]} value={gif.shortSide} onChange={(v) => setGif({ ...gif, shortSide: v })} format={(v) => `${v} px`} />
              <Choice label="Images par seconde" cols={3} options={[10, 12, 15]} value={gif.fps} onChange={(v) => setGif({ ...gif, fps: v })} format={(v) => `${v} i/s`} />
            </>
          )}
          <div className="mb-5 rounded border border-line bg-bg px-3 py-2.5 text-xs text-mute">{summary}</div>
          {format === 'mp4' && opts.shortSide === 2160 && <p className="-mt-3 mb-4 text-[11px] leading-relaxed text-mute">La 4K demande beaucoup de mémoire et un encodeur matériel : selon l’appareil, l’export peut échouer.</p>}
          <div className="flex justify-end gap-2">
            <Button variant="subtle" onClick={onClose}>
              Annuler
            </Button>
            <Button variant="primary" disabled={duration <= 0} onClick={() => void start()}>
              <Download size={15} /> Exporter
            </Button>
          </div>
          {duration <= 0 && <p className="mt-3 text-right text-xs text-mute">Ajoutez au moins un clip à la timeline.</p>}
        </>
      )}
    </Dialog>
  );
}
