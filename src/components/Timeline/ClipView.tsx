import clsx from 'clsx';
import { ImageIcon, Music, Rewind, Type, VolumeX } from 'lucide-react';
import { memo, useEffect, useRef, type PointerEvent } from 'react';
import { formatDuration, sourceTime } from '../../core/project';
import type { Clip, MediaAsset, TrackKind } from '../../core/types';
import { moveClip, trimClip } from '../../store/actions';
import { useMedia } from '../../store/mediaStore';
import { useProject } from '../../store/projectStore';
import { useSelection } from '../../store/selectionStore';
import { useUi } from '../../store/uiStore';

const MAX_TILES = 240;

/** Bande de miniatures : chaque tuile affiche la vignette du sprite la plus proche de son temps source. */
const Filmstrip = memo(function Filmstrip({ clip, media, width, height, pps }: { clip: Clip; media: MediaAsset; width: number; height: number; pps: number }) {
  const url = useMedia((s) => s.resources[media.id]?.thumbUrl);
  const t = media.thumbs;
  if (!url || !t) return null;
  const tileW = Math.max(8, (height * t.tileW) / t.tileH);
  const n = Math.min(MAX_TILES, Math.ceil(width / tileW));
  const tiles = [];
  for (let i = 0; i < n; i++) {
    const time = sourceTime(clip, clip.start + ((i + 0.5) * tileW) / pps);
    const idx = media.kind === 'image' ? 0 : Math.max(0, Math.min(t.count - 1, Math.floor(time / t.interval)));
    tiles.push(
      <div
        key={i}
        className="h-full shrink-0"
        style={{ width: tileW, backgroundImage: `url(${url})`, backgroundSize: `${t.count * tileW}px ${height}px`, backgroundPosition: `-${idx * tileW}px 0` }}
      />,
    );
  }
  return <div className="pointer-events-none absolute inset-0 flex overflow-hidden opacity-90">{tiles}</div>;
});

/** Forme d'onde de la portion visible du son (canvas plafonné en largeur, étiré en CSS). */
const Waveform = memo(function Waveform({ clip, media, width, height }: { clip: Clip; media: MediaAsset; width: number; height: number }) {
  const peaks = useMedia((s) => s.resources[media.id]?.peaks);
  const ref = useRef<HTMLCanvasElement>(null);
  const cw = Math.max(1, Math.min(4096, Math.ceil(width)));
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx || !peaks || !media.peaksPerSec) return;
    c.width = cw;
    c.height = height;
    ctx.clearRect(0, 0, cw, height);
    ctx.fillStyle = '#22d3ee';
    const mid = height / 2 + 5;
    const amp = height / 2 - 8;
    for (let x = 0; x < cw; x += 2) {
      const i = Math.floor(sourceTime(clip, clip.start + (x / cw) * clip.duration) * media.peaksPerSec);
      const v = Math.min(1, (peaks[i] ?? 0) * clip.volume);
      const h = Math.max(1, v * amp);
      ctx.fillRect(x, mid - h, 1.2, h * 2);
    }
  }, [peaks, cw, height, clip, media.peaksPerSec]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full opacity-80" />;
});

interface Props {
  clip: Clip;
  media: MediaAsset | undefined;
  trackKind: TrackKind;
  height: number;
  pps: number;
  selected: boolean;
}

type Mode = 'move' | 'l' | 'r';

export const ClipView = memo(function ClipView({ clip, media, trackKind, height, pps, selected }: Props) {
  const width = Math.max(2, clip.duration * pps);

  /**
   * Geste unique pour déplacer ou rogner. Tant que le pointeur n'a pas bougé de 3 px, c'est
   * un simple clic (sélection). Ensuite : beginGesture → mutations transitoires → endGesture,
   * ce qui ne produit qu'une seule entrée d'historique pour tout le glisser.
   */
  const start = (mode: Mode) => (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    const sel = useSelection.getState();
    if (additive) sel.select(clip.id, true);
    else if (!sel.ids.includes(clip.id)) sel.select(clip.id);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const orig = clip;
    let started = false;

    const onMove = (ev: globalThis.PointerEvent) => {
      const dx = ev.clientX - x0;
      if (!started) {
        if (Math.abs(dx) < 3 && Math.abs(ev.clientY - y0) < 3) return;
        started = true;
        useProject.getState().beginGesture();
        if (!additive) useSelection.getState().set([clip.id]);
      }
      const dt = dx / useUi.getState().pxPerSec;
      if (mode === 'move') {
        // Piste survolée : on cherche la « lane » sous le pointeur.
        const lane = document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => el instanceof HTMLElement && el.dataset.trackId);
        const trackId = lane instanceof HTMLElement ? (lane.dataset.trackId ?? orig.trackId) : orig.trackId;
        moveClip(clip.id, trackId, orig.start + dt);
      } else trimClip(clip.id, mode, orig, dt);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (started) useProject.getState().endGesture();
      else if (!additive) useSelection.getState().set([clip.id]);
      useUi.getState().set({ snapLine: null });
    };
    // Écouteurs sur window (et non sur l'élément) : quand le clip change de piste, React
    // recrée son élément ; le geste doit survivre à ce remontage.
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const isText = clip.kind === 'text';
  const isAudio = trackKind === 'audio';
  const Icon = isText ? Type : isAudio ? Music : media?.kind === 'image' ? ImageIcon : null;
  const label = isText ? (clip.text?.content.replace(/\n/g, ' ') ?? '') : (media?.name ?? '');
  const inner = height - 6;
  const speed = !isText && media?.kind !== 'image' && (Math.abs(clip.speed - 1) > 0.01 || clip.speedCurve) ? (clip.speedCurve ? 'courbe' : `${clip.speed.toFixed(clip.speed < 1 ? 2 : 1)}x`) : null;

  return (
    <div
      data-clip-id={clip.id}
      onPointerDown={start('move')}
      className={clsx(
        'group absolute top-[3px] cursor-grab touch-none overflow-hidden rounded-[5px] active:cursor-grabbing',
        isText ? (clip.words ? 'bg-[#5b3a1a]' : 'bg-[#4a2f7a]') : isAudio ? 'bg-[#0d3640]' : 'bg-[#1d2733]',
        selected ? 'z-10 ring-2 ring-white' : 'ring-1 ring-black/50 hover:ring-white/40',
      )}
      style={{ left: clip.start * pps, width, height: inner }}
    >
      {media && !isText && (isAudio ? <Waveform clip={clip} media={media} width={width} height={inner} /> : <Filmstrip clip={clip} media={media} width={width} height={inner} pps={pps} />)}
      {width > 34 && (
        <div className={clsx('pointer-events-none absolute left-1 flex max-w-[calc(100%-8px)] items-center gap-1 rounded px-1 py-px text-[10px] leading-4 text-ink', isText ? 'top-1/2 -translate-y-1/2' : 'top-1 bg-black/55')}>
          {Icon && <Icon size={10} className="shrink-0" />}
          {clip.muted && <VolumeX size={10} className="shrink-0 text-red-300" />}
          {clip.reversed && <Rewind size={10} className="shrink-0 text-accent" />}
          <span className="truncate">{label}</span>
          {!isText && <span className="shrink-0 tabular-nums text-ink/60">{formatDuration(clip.duration)}</span>}
          {speed && <span className="shrink-0 rounded bg-accent/25 px-1 text-accent">{speed}</span>}
        </div>
      )}
      {/* Images clés */}
      {clip.keyframes.map((k) => (
        <span
          key={k.id}
          className="pointer-events-none absolute bottom-[3px] h-[7px] w-[7px] -translate-x-1/2 rotate-45 border border-black/60 bg-yellow-300"
          style={{ left: k.time * pps }}
        />
      ))}
      {/* Fondus sonores */}
      {clip.fadeIn > 0 && <span className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-black/70 to-transparent" style={{ width: clip.fadeIn * pps }} />}
      {clip.fadeOut > 0 && <span className="pointer-events-none absolute inset-y-0 right-0 bg-gradient-to-l from-black/70 to-transparent" style={{ width: clip.fadeOut * pps }} />}
      {/* Poignées de trim */}
      {(['l', 'r'] as const).map((edge) => (
        <div
          key={edge}
          onPointerDown={start(edge)}
          className={clsx(
            'absolute top-0 z-10 flex h-full cursor-ew-resize touch-none items-center justify-center transition',
            edge === 'l' ? 'left-0' : 'right-0',
            width < 24 ? 'w-[5px]' : 'w-[11px]',
            selected ? 'bg-white' : 'bg-white/0 group-hover:bg-white/50',
          )}
        >
          <span className={clsx('h-3.5 w-[2px] rounded-full bg-black/60', !selected && 'opacity-0 group-hover:opacity-100')} />
        </div>
      ))}
    </div>
  );
});
