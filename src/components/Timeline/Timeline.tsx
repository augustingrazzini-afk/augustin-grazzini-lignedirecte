import clsx from 'clsx';
import { Blend, Camera, Copy, Eye, EyeOff, Film, Flag, Layers, Magnet, Music, Redo2, Rewind, Scissors, Trash2, Type, Undo2, Volume2, VolumeX, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { engine } from '../../core/playback';
import { freezeFrame } from '../../core/freeze';
import { clipEnd, clipType, projectDuration, transitionDuration } from '../../core/project';
import type { Clip, MediaAsset, Track } from '../../core/types';
import { useIsMobile } from '../../hooks/useIsMobile';
import { addMediaToTimeline, deleteSelected, duplicateSelected, patchTrack, splitAtPlayhead, toggleMarker, toggleReverse } from '../../store/actions';
import { usePlayback } from '../../store/playbackStore';
import { useProject } from '../../store/projectStore';
import { useSelection } from '../../store/selectionStore';
import { MAX_PPS, MIN_PPS, useUi } from '../../store/uiStore';
import { MEDIA_MIME } from '../Sidebar/MediaPanel';
import { Button } from '../ui/Button';
import { ClipView } from './ClipView';
import { RULER_H, TRACK_H, headerWidth } from './constants';
import { Ruler } from './Ruler';

const TRACK_ICON = { text: Type, main: Film, overlay: Layers, audio: Music };

function Toolbar({ fit }: { fit(): void }) {
  const pps = useUi((s) => s.pxPerSec);
  const snap = useUi((s) => s.snapEnabled);
  const hasSel = useSelection((s) => s.ids.length > 0);
  const canUndo = useProject((s) => s.past.length > 0);
  const canRedo = useProject((s) => s.future.length > 0);
  const hasClips = useProject((s) => (s.project?.clips.length ?? 0) > 0);
  // Curseur logarithmique : le zoom paraît régulier d'un bout à l'autre.
  const toSlider = (v: number) => Math.log(v / MIN_PPS) / Math.log(MAX_PPS / MIN_PPS);
  const fromSlider = (v: number) => MIN_PPS * Math.pow(MAX_PPS / MIN_PPS, v);
  return (
    <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-line px-2">
      <Button size="icon" aria-label="Annuler" title="Annuler (Ctrl+Z)" disabled={!canUndo} onClick={() => useProject.getState().undo()} className="md:hidden">
        <Undo2 size={16} />
      </Button>
      <Button size="icon" aria-label="Rétablir" title="Rétablir" disabled={!canRedo} onClick={() => useProject.getState().redo()} className="md:hidden">
        <Redo2 size={16} />
      </Button>
      <Button size="icon" aria-label="Couper" title="Couper à la tête de lecture (S ou Ctrl+B)" disabled={!hasClips} onClick={() => void splitAtPlayhead()}>
        <Scissors size={16} />
      </Button>
      <Button size="icon" aria-label="Dupliquer" title="Dupliquer (Ctrl+D)" disabled={!hasSel} onClick={duplicateSelected}>
        <Copy size={15} />
      </Button>
      <Button size="icon" aria-label="Supprimer" title="Supprimer (Suppr)" disabled={!hasSel} onClick={deleteSelected}>
        <Trash2 size={16} />
      </Button>
      <Button
        size="icon"
        aria-label="Arrêt sur image"
        title="Arrêt sur image à la tête de lecture"
        disabled={!hasClips}
        onClick={() => void freezeFrame()}
      >
        <Camera size={15} />
      </Button>
      <Button
        size="icon"
        aria-label="Inverser"
        title="Lire le clip à l’envers"
        disabled={!hasSel}
        onClick={() => {
          const p = useProject.getState().project;
          for (const id of useSelection.getState().ids) {
            const c = p?.clips.find((x) => x.id === id);
            if (p && c && clipType(p, c) !== 'text' && clipType(p, c) !== 'image') toggleReverse(id);
          }
        }}
      >
        <Rewind size={15} />
      </Button>
      <Button size="icon" aria-label="Marqueur" title="Ajouter / retirer un marqueur (M)" onClick={toggleMarker}>
        <Flag size={14} />
      </Button>
      <div className="flex-1" />
      <Button size="icon" aria-label="Aimantation" aria-pressed={snap} title="Aimantation" active={snap} onClick={() => useUi.getState().set({ snapEnabled: !snap })}>
        <Magnet size={15} />
      </Button>
      <Button size="icon" aria-label="Dézoomer" title="Dézoomer" onClick={() => useUi.getState().setPxPerSec(pps / 1.4)} className="max-md:hidden">
        <ZoomOut size={15} />
      </Button>
      <input
        type="range"
        aria-label="Zoom de la timeline"
        min={0}
        max={1}
        step={0.001}
        value={toSlider(pps)}
        onChange={(e) => useUi.getState().setPxPerSec(fromSlider(Number(e.target.value)))}
        className="w-24 md:w-28"
      />
      <Button size="icon" aria-label="Zoomer" title="Zoomer (Ctrl + molette)" onClick={() => useUi.getState().setPxPerSec(pps * 1.4)} className="max-md:hidden">
        <ZoomIn size={15} />
      </Button>
      <Button size="sm" title="Ajuster à la largeur" onClick={fit} className="max-md:hidden">
        Ajuster
      </Button>
    </div>
  );
}

function TrackHeader({ track, width, mobile }: { track: Track; width: number; mobile: boolean }) {
  const Icon = TRACK_ICON[track.kind];
  const audio = track.kind === 'audio';
  const off = audio ? track.muted : track.hidden;
  const Toggle = audio ? (off ? VolumeX : Volume2) : off ? EyeOff : Eye;
  return (
    <div className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 border-b border-r border-line bg-panel px-2" style={{ width }}>
      {!mobile && <Icon size={13} className="shrink-0 text-mute" />}
      {!mobile && <span className="min-w-0 flex-1 truncate text-[10px] font-medium text-mute">{track.name}</span>}
      <button
        aria-label={audio ? (off ? `Réactiver le son de ${track.name}` : `Couper le son de ${track.name}`) : off ? `Afficher ${track.name}` : `Masquer ${track.name}`}
        aria-pressed={off}
        onClick={() => patchTrack(track.id, audio ? { muted: !track.muted } : { hidden: !track.hidden })}
        className={clsx('rounded p-1 transition hover:bg-white/10', off ? 'text-red-300' : 'text-mute hover:text-ink')}
      >
        <Toggle size={13} />
      </button>
    </div>
  );
}

export function Timeline() {
  const tracks = useProject((s) => s.project?.tracks);
  const clips = useProject((s) => s.project?.clips);
  const media = useProject((s) => s.project?.media);
  const fps = useProject((s) => s.project?.fps ?? 30);
  const duration = useProject((s) => (s.project ? projectDuration(s.project) : 0));
  const pps = useUi((s) => s.pxPerSec);
  const snapLine = useUi((s) => s.snapLine);
  const markers = useProject((s) => s.project?.markers);
  const transitionClipId = useUi((s) => s.transitionClipId);
  const [lasso, setLasso] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const selected = useSelection((s) => s.ids);
  const mobile = useIsMobile();
  const headerW = headerWidth(mobile);
  const scrollRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const [viewW, setViewW] = useState(0);
  const [dropTrack, setDropTrack] = useState<string | null>(null);
  /** Ancre du zoom : temps et position écran à conserver lors d'un changement d'échelle. */
  const zoomAnchor = useRef<{ time: number; x: number } | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const timeAt = useCallback(
    (clientX: number): number => {
      const el = scrollRef.current;
      if (!el) return 0;
      return Math.max(0, (clientX - el.getBoundingClientRect().left + el.scrollLeft - headerW) / useUi.getState().pxPerSec);
    },
    [headerW],
  );

  // Ctrl + molette : zoom centré sur le curseur (écouteur non passif pour bloquer le zoom page).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAnchor.current = { time: timeAt(e.clientX), x: e.clientX - el.getBoundingClientRect().left };
      const ui = useUi.getState();
      ui.setPxPerSec(ui.pxPerSec * Math.exp(-e.deltaY * 0.0025));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [timeAt]);

  // Après un zoom : on recale le défilement pour garder l'ancre (curseur, sinon tête de lecture) en place.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const a = zoomAnchor.current;
    zoomAnchor.current = null;
    if (a) el.scrollLeft = headerW + a.time * pps - a.x;
    else {
      const x = headerW + usePlayback.getState().time * pps;
      if (x < el.scrollLeft + headerW || x > el.scrollLeft + el.clientWidth) el.scrollLeft = x - el.clientWidth / 2;
    }
  }, [pps, headerW]);

  // Tête de lecture : positionnée de façon impérative (aucun re-rendu React à chaque image).
  useEffect(() => {
    const place = () => {
      const { time, playing } = usePlayback.getState();
      const line = playheadRef.current;
      const el = scrollRef.current;
      if (!line || !el) return;
      const x = headerW + time * pps;
      line.style.transform = `translateX(${x}px)`;
      if (playing && (x > el.scrollLeft + el.clientWidth - 24 || x < el.scrollLeft + headerW)) el.scrollLeft = x - headerW - 24;
    };
    place();
    return usePlayback.subscribe(place);
  }, [pps, headerW]);

  /** Scrub : déplace la tête de lecture tant que le pointeur est enfoncé (calé sur les images). */
  const scrub = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);
      const go = (x: number) => engine.seek(Math.round(timeAt(x) * fps) / fps);
      go(e.clientX);
      const move = (ev: globalThis.PointerEvent) => go(ev.clientX);
      const up = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', up);
        target.removeEventListener('pointercancel', up);
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', up);
      target.addEventListener('pointercancel', up);
    },
    [timeAt, fps],
  );

  /**
   * Fond d'une piste : un clic déplace la tête de lecture ; un glisser trace un lasso qui
   * sélectionne tous les clips touchés.
   */
  const laneDown = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const content = contentRef.current;
    if (!content) return;
    const origin = content.getBoundingClientRect();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const additive = e.shiftKey;
    const base = additive ? useSelection.getState().ids : [];
    let dragging = false;
    const move = (ev: globalThis.PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      dragging = true;
      const l = Math.min(x0, ev.clientX);
      const t = Math.min(y0, ev.clientY);
      const r = Math.max(x0, ev.clientX);
      const b = Math.max(y0, ev.clientY);
      setLasso({ x: l - origin.left, y: t - origin.top, w: r - l, h: b - t });
      const hits = [...content.querySelectorAll<HTMLElement>('[data-clip-id]')]
        .filter((el) => {
          const q = el.getBoundingClientRect();
          return q.left < r && q.right > l && q.top < b && q.bottom > t;
        })
        .map((el) => el.dataset.clipId as string);
      useSelection.getState().set([...new Set([...base, ...hits])]);
    };
    const up = (ev: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setLasso(null);
      if (!dragging) {
        if (!additive) useSelection.getState().clear();
        engine.seek(Math.round(timeAt(ev.clientX) * fps) / fps);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const fit = () => {
    if (duration > 0 && viewW > 0) useUi.getState().setPxPerSec((viewW - headerW - 40) / duration);
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  };

  const onDrop = (trackId: string) => (e: DragEvent) => {
    const id = e.dataTransfer.getData(MEDIA_MIME);
    setDropTrack(null);
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    addMediaToTimeline(id, { trackId, at: timeAt(e.clientX) });
  };

  if (!tracks || !clips || !media) return null;
  const mediaById = new Map<string, MediaAsset>(media.map((m) => [m.id, m]));
  const byTrack = new Map<string, Clip[]>();
  for (const c of clips) byTrack.set(c.trackId, [...(byTrack.get(c.trackId) ?? []), c]);
  const contentW = Math.max(headerW + (duration + 6) * pps, viewW);

  return (
    <section className="flex h-full min-h-0 flex-col bg-panel" aria-label="Timeline">
      <Toolbar fit={fit} />
      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-[#131315]">
        <div ref={contentRef} className="relative min-h-full" style={{ width: contentW }}>
          <Ruler scrollRef={scrollRef} pps={pps} viewW={viewW} headerW={headerW} onScrub={scrub} />
          {tracks.map((track) => {
            const h = TRACK_H[track.kind];
            const list = byTrack.get(track.id) ?? [];
            return (
              <div key={track.id} className="flex" style={{ height: h }}>
                <TrackHeader track={track} width={headerW} mobile={mobile} />
                <div
                  data-track-id={track.id}
                  onPointerDown={laneDown}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes(MEDIA_MIME)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    setDropTrack(track.id);
                  }}
                  onDragLeave={() => setDropTrack((t) => (t === track.id ? null : t))}
                  onDrop={onDrop(track.id)}
                  className={clsx(
                    'relative flex-1 touch-none border-b border-line/70 transition-colors',
                    track.kind === 'main' && 'bg-white/[0.025]',
                    dropTrack === track.id && 'bg-accent/10',
                    (track.hidden || track.muted) && 'opacity-50',
                  )}
                >
                  {list.length === 0 && track.kind === 'main' && (
                    <div className="pointer-events-none absolute inset-y-[3px] left-1 flex w-[280px] max-w-[70vw] items-center justify-center rounded-[5px] border border-dashed border-line text-[11px] text-mute">
                      Glissez un média ici pour commencer
                    </div>
                  )}
                  {list.map((c) => {
                    const m = mediaById.get(c.mediaId);
                    return c.kind === 'text' || m ? <ClipView key={c.id} clip={c} media={m} trackKind={track.kind} height={h} pps={pps} selected={selected.includes(c.id)} /> : null;
                  })}
                  {/* Jonctions de la piste principale : bouton de transition entre deux clips */}
                  {track.kind === 'main' &&
                    [...list]
                      .sort((a, b) => a.start - b.start)
                      .map((c, i, sorted) => {
                        const next = sorted[i + 1];
                        if (!next) return null;
                        const d = c.transition ? transitionDuration(c.transition, c, next) : 0;
                        const active = transitionClipId === c.id;
                        return (
                          <button
                            key={`tr-${c.id}`}
                            aria-label={c.transition ? 'Modifier la transition' : 'Ajouter une transition'}
                            title={c.transition ? 'Modifier la transition' : 'Ajouter une transition'}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => useUi.getState().set({ transitionClipId: c.id, sidebarTab: 'transitions', mobilePanel: true })}
                            className={clsx(
                              'absolute top-1/2 z-20 flex h-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[4px] border transition hover:scale-110',
                              c.transition ? 'border-accent bg-accent text-black' : 'border-white/30 bg-[#2a2a2e] text-ink/70 hover:text-ink',
                              active && 'ring-2 ring-white',
                            )}
                            style={{ left: clipEnd(c) * pps, width: Math.max(18, d * pps) }}
                          >
                            <Blend size={11} />
                          </button>
                        );
                      })}
                </div>
              </div>
            );
          })}
          {/* Zone vide sous les pistes : clic = déplacement de la tête de lecture */}
          <div className="h-10" style={{ marginLeft: headerW }} onPointerDown={scrub} />
          {markers?.map((m) => (
            <div key={m} className="pointer-events-none absolute bottom-0 z-[14] w-px bg-fuchsia-400/70" style={{ top: RULER_H - 8, left: headerW + m * pps }}>
              <span className="absolute -left-[3px] top-0 h-[7px] w-[7px] rounded-full bg-fuchsia-400" />
            </div>
          ))}
          {lasso && <div className="pointer-events-none absolute z-30 rounded-sm border border-accent bg-accent/15" style={{ left: lasso.x, top: lasso.y, width: lasso.w, height: lasso.h }} />}
          {snapLine !== null && (
            <div className="pointer-events-none absolute bottom-0 z-[15] w-px bg-yellow-300" style={{ top: RULER_H, left: headerW + snapLine * pps }} />
          )}
          <div ref={playheadRef} className="pointer-events-none absolute bottom-0 left-0 z-[15] -ml-px w-[2px] bg-accent will-change-transform" style={{ top: RULER_H - 2 }} />
        </div>
      </div>
    </section>
  );
}
