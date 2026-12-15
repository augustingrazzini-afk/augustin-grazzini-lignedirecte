import { Maximize, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { engine } from '../core/playback';
import { formatTimecode, projectDuration, ratioValue } from '../core/project';
import { usePlayback } from '../store/playbackStore';
import { useProject } from '../store/projectStore';
import { PreviewOverlay } from './PreviewOverlay';
import { Button } from './ui/Button';

/** Le timecode s'abonne seul au temps : le reste de l'aperçu ne se re-rend pas à chaque image. */
function Timecode({ duration }: { duration: number }) {
  const time = usePlayback((s) => s.time);
  return (
    <span className="whitespace-nowrap text-xs tabular-nums text-ink/90">
      <span className="text-accent">{formatTimecode(time)}</span>
      <span className="text-mute"> / {formatTimecode(duration)}</span>
    </span>
  );
}

export function Preview() {
  const ratio = useProject((s) => s.project?.ratio ?? '9:16');
  const fps = useProject((s) => s.project?.fps ?? 30);
  const duration = useProject((s) => (s.project ? projectDuration(s.project) : 0));
  const empty = useProject((s) => (s.project?.clips.length ?? 0) === 0);
  const playing = usePlayback((s) => s.playing);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Taille CSS « contain » ; la résolution interne suit l'écran, plafonnée pour rester fluide.
  const a = ratioValue(ratio);
  const cssW = Math.max(0, Math.floor(Math.min(box.w, box.h * a)));
  const cssH = Math.max(0, Math.floor(cssW / a));
  const scale = Math.min(window.devicePixelRatio || 1, 2, 1080 / Math.max(1, Math.min(cssW, cssH)));
  const pxW = Math.max(2, Math.round(cssW * scale));
  const pxH = Math.max(2, Math.round(cssH * scale));

  useEffect(() => {
    engine.attach(canvas.current);
    return () => engine.attach(null);
  }, []);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.width = pxW;
    c.height = pxH;
    engine.invalidate();
  }, [pxW, pxH]);

  const time = () => usePlayback.getState().time;

  return (
    <section ref={wrap} className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg" aria-label="Aperçu">
      <div ref={stage} className="relative flex min-h-0 flex-1 items-center justify-center p-3 md:p-5">
        <div className="relative" style={{ width: cssW, height: cssH }}>
          <canvas ref={canvas} style={{ width: cssW, height: cssH }} className="block rounded-[4px] bg-black shadow-[0_0_0_1px_#2a2a2e]" />
          <PreviewOverlay width={cssW} height={cssH} />
        </div>
        {empty && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8 text-center text-xs leading-relaxed text-mute">
            <span className="max-w-[180px]">Importez un média puis ajoutez-le à la timeline</span>
          </div>
        )}
      </div>
      <div className="flex h-11 shrink-0 items-center gap-2 border-t border-line px-3">
        <div className="flex-1">
          <Timecode duration={duration} />
        </div>
        <Button size="icon" aria-label="Image précédente" title="Image précédente (←)" onClick={() => engine.seek(time() - 1 / fps)}>
          <SkipBack size={15} />
        </Button>
        <Button
          size="icon"
          aria-label={playing ? 'Pause' : 'Lecture'}
          title="Lecture / pause (Espace)"
          className="!h-9 !w-9 rounded-full bg-white/10 text-ink hover:bg-white/20"
          onClick={() => engine.toggle()}
        >
          {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="translate-x-px" />}
        </Button>
        <Button size="icon" aria-label="Image suivante" title="Image suivante (→)" onClick={() => engine.seek(time() + 1 / fps)}>
          <SkipForward size={15} />
        </Button>
        <div className="flex flex-1 items-center justify-end gap-1">
          <span className="rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-mute">{ratio}</span>
          <Button
            size="icon"
            aria-label="Plein écran"
            title="Plein écran"
            onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen())}
          >
            <Maximize size={15} />
          </Button>
        </div>
      </div>
    </section>
  );
}
