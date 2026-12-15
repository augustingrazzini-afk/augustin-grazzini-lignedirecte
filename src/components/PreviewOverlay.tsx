import { RotateCw } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { kfValue } from '../core/anim';
import { findMedia, visibleClips } from '../core/project';
import { contentSize } from '../core/render';
import type { Clip, Project } from '../core/types';
import { setAnimatable } from '../store/actions';
import { usePlayback } from '../store/playbackStore';
import { useProject } from '../store/projectStore';
import { useSelection } from '../store/selectionStore';

interface Box {
  clip: Clip;
  cx: number;
  cy: number;
  w: number;
  h: number;
  rot: number;
}

let measureCtx: CanvasRenderingContext2D | null = null;
const measurer = () => (measureCtx ??= document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D);

/** Boîte englobante (en pixels CSS de l'aperçu) d'un clip à l'instant `time`. */
function boxOf(project: Project, clip: Clip, time: number, W: number, H: number): Box | null {
  const size = contentSize(measurer(), clip, findMedia(project, clip.mediaId), W, H);
  if (!size) return null;
  const local = time - clip.start;
  const scale = kfValue(clip, 'scale', local);
  return {
    clip,
    cx: W / 2 + kfValue(clip, 'x', local) * W,
    cy: H / 2 + kfValue(clip, 'y', local) * H,
    w: size.w * scale,
    h: size.h * scale,
    rot: kfValue(clip, 'rotation', local),
  };
}

function contains(b: Box, x: number, y: number): boolean {
  const a = (-b.rot * Math.PI) / 180;
  const dx = x - b.cx;
  const dy = y - b.cy;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

const SNAP = 0.012;

/**
 * Calque interactif posé sur le canvas : sélection au clic, déplacement, mise à l'échelle par
 * les coins, rotation, avec guides d'alignement (centre et bords). Masqué pendant la lecture.
 */
export function PreviewOverlay({ width, height }: { width: number; height: number }) {
  const project = useProject((s) => s.project);
  const ids = useSelection((s) => s.ids);
  const time = usePlayback((s) => (s.playing ? -1 : s.time));
  const root = useRef<HTMLDivElement>(null);
  const [guides, setGuides] = useState<{ v: number | null; h: number | null }>({ v: null, h: null });

  const boxes = useMemo(() => {
    if (!project || time < 0 || width <= 0) return [];
    return visibleClips(project, time)
      .map((v) => boxOf(project, v.clip, time, width, height))
      .filter((b): b is Box => !!b);
  }, [project, time, width, height]);

  if (!project || time < 0) return null;
  const selected = ids.length === 1 ? boxes.find((b) => b.clip.id === ids[0]) : undefined;

  const local = (e: { clientX: number; clientY: number }) => {
    const r = root.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };

  const drag = (e: PointerEvent, onMove: (x: number, y: number) => void) => {
    e.stopPropagation();
    e.preventDefault();
    useProject.getState().beginGesture();
    const move = (ev: globalThis.PointerEvent) => {
      const p = local(ev);
      onMove(p.x, p.y);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      useProject.getState().endGesture();
      setGuides({ v: null, h: null });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const startMove = (b: Box) => (e: PointerEvent) => {
    const p0 = local(e);
    const x0 = (b.cx - width / 2) / width;
    const y0 = (b.cy - height / 2) / height;
    const halfW = b.w / 2 / width;
    const halfH = b.h / 2 / height;
    drag(e, (x, y) => {
      let nx = x0 + (x - p0.x) / width;
      let ny = y0 + (y - p0.y) / height;
      // Aimantation : centre du cadre, puis bords du cadre.
      let gv: number | null = null;
      let gh: number | null = null;
      for (const [target, guide] of [[0, 0.5], [-0.5 + halfW, 0], [0.5 - halfW, 1]] as const) {
        if (Math.abs(nx - target) < SNAP) {
          nx = target;
          gv = guide;
          break;
        }
      }
      for (const [target, guide] of [[0, 0.5], [-0.5 + halfH, 0], [0.5 - halfH, 1]] as const) {
        if (Math.abs(ny - target) < SNAP) {
          ny = target;
          gh = guide;
          break;
        }
      }
      setGuides({ v: gv, h: gh });
      setAnimatable(b.clip.id, 'x', nx, false);
      setAnimatable(b.clip.id, 'y', ny, false);
    });
  };

  const startScale = (b: Box) => (e: PointerEvent) => {
    const p0 = local(e);
    const d0 = Math.max(4, Math.hypot(p0.x - b.cx, p0.y - b.cy));
    const s0 = kfValue(b.clip, 'scale', time - b.clip.start);
    drag(e, (x, y) => setAnimatable(b.clip.id, 'scale', Math.min(20, Math.max(0.05, (s0 * Math.hypot(x - b.cx, y - b.cy)) / d0)), false));
  };

  const startRotate = (b: Box) => (e: PointerEvent) => {
    const p0 = local(e);
    const a0 = Math.atan2(p0.y - b.cy, p0.x - b.cx);
    drag(e, (x, y) => {
      let deg = b.rot + ((Math.atan2(y - b.cy, x - b.cx) - a0) * 180) / Math.PI;
      const near = Math.round(deg / 90) * 90;
      if (Math.abs(deg - near) < 3) deg = near; // aimantation aux angles droits
      setAnimatable(b.clip.id, 'rotation', Math.round(deg * 10) / 10, false);
    });
  };

  /** Clic dans le vide : sélectionne le clip le plus haut sous le pointeur, sinon désélectionne. */
  const pick = (e: PointerEvent) => {
    const p = local(e);
    const hit = [...boxes].reverse().find((b) => contains(b, p.x, p.y));
    if (!hit) return useSelection.getState().clear();
    useSelection.getState().set([hit.clip.id]);
    startMove(hit)(e);
  };

  const corner = 'absolute h-3 w-3 rounded-full border-2 border-accent bg-white shadow';
  return (
    <div ref={root} className="absolute inset-0 touch-none overflow-hidden" style={{ width, height }} onPointerDown={pick} onClick={(e) => e.stopPropagation()}>
      {guides.v !== null && <div className="pointer-events-none absolute inset-y-0 w-px bg-fuchsia-400" style={{ left: `calc(${guides.v * 100}% - ${guides.v === 1 ? 1 : 0}px)` }} />}
      {guides.h !== null && <div className="pointer-events-none absolute inset-x-0 h-px bg-fuchsia-400" style={{ top: `calc(${guides.h * 100}% - ${guides.h === 1 ? 1 : 0}px)` }} />}
      {selected && (
        <div
          className="absolute cursor-move border-[1.5px] border-accent"
          style={{ left: selected.cx - selected.w / 2, top: selected.cy - selected.h / 2, width: selected.w, height: selected.h, transform: `rotate(${selected.rot}deg)` }}
          onPointerDown={startMove(selected)}
        >
          {(['-left-1.5 -top-1.5 cursor-nwse-resize', '-right-1.5 -top-1.5 cursor-nesw-resize', '-left-1.5 -bottom-1.5 cursor-nesw-resize', '-right-1.5 -bottom-1.5 cursor-nwse-resize'] as const).map((pos) => (
            <span key={pos} className={`${corner} ${pos}`} onPointerDown={startScale(selected)} />
          ))}
          <span
            className="absolute -bottom-9 left-1/2 flex h-6 w-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border border-accent bg-panel text-accent shadow"
            onPointerDown={startRotate(selected)}
            title="Rotation"
          >
            <RotateCw size={12} />
          </span>
        </div>
      )}
    </div>
  );
}
