import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';
import { usePlayback } from '../../store/playbackStore';
import { RULER_H } from './constants';

const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600, 1800];

function label(t: number, sub: boolean): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return sub ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.round(s)).padStart(2, '0')}`;
}

interface Props {
  scrollRef: RefObject<HTMLDivElement>;
  pps: number;
  viewW: number;
  headerW: number;
  onScrub(e: PointerEvent<HTMLElement>): void;
}

/**
 * Règle temporelle dessinée sur un canvas de la largeur visible (collé à gauche en sticky) :
 * seules les graduations visibles sont tracées, quel que soit le zoom ou la durée.
 */
export function Ruler({ scrollRef, pps, viewW, headerW, onScrub }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const scroller = scrollRef.current;
    if (!canvas || !scroller || viewW <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(RULER_H * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const sl = scroller.scrollLeft;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#151517';
      ctx.fillRect(0, 0, viewW, RULER_H);
      // Graduations adaptatives : un pas majeur fait au moins ~90 px.
      const major = STEPS.find((s) => s * pps >= 90) ?? 3600;
      const minor = major / 5;
      const first = Math.max(0, Math.floor((sl - headerW) / pps / minor));
      const last = Math.ceil((sl + viewW - headerW) / pps / minor);
      ctx.font = '10px "Inter Variable", system-ui, sans-serif';
      ctx.textBaseline = 'top';
      for (let i = first; i <= last; i++) {
        const t = i * minor;
        const x = Math.round(headerW + t * pps - sl) + 0.5;
        const isMajor = i % 5 === 0;
        ctx.strokeStyle = isMajor ? '#4a4a52' : '#2e2e33';
        ctx.beginPath();
        ctx.moveTo(x, isMajor ? RULER_H - 11 : RULER_H - 5);
        ctx.lineTo(x, RULER_H);
        ctx.stroke();
        if (isMajor) {
          ctx.fillStyle = '#8b8b93';
          ctx.fillText(label(t, major < 1), x + 4, 4);
        }
      }
      // Poignée de la tête de lecture.
      const px = headerW + usePlayback.getState().time * pps - sl;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(px - 6, RULER_H - 14);
      ctx.lineTo(px + 6, RULER_H - 14);
      ctx.lineTo(px + 6, RULER_H - 7);
      ctx.lineTo(px, RULER_H);
      ctx.lineTo(px - 6, RULER_H - 7);
      ctx.closePath();
      ctx.fill();
      // Coin au-dessus des en-têtes de pistes.
      ctx.fillStyle = '#1a1a1c';
      ctx.fillRect(0, 0, headerW, RULER_H);
      ctx.fillStyle = '#2a2a2e';
      ctx.fillRect(headerW - 1, 0, 1, RULER_H);
      ctx.fillRect(0, RULER_H - 1, viewW, 1);
    };

    draw();
    scroller.addEventListener('scroll', draw, { passive: true });
    const unsub = usePlayback.subscribe((s, prev) => s.time !== prev.time && draw());
    return () => {
      scroller.removeEventListener('scroll', draw);
      unsub();
    };
  }, [scrollRef, pps, viewW, headerW]);

  return (
    <div className="sticky top-0 z-30" style={{ height: RULER_H }}>
      <canvas
        ref={ref}
        onPointerDown={onScrub}
        className="sticky left-0 block cursor-pointer touch-none"
        style={{ width: viewW, height: RULER_H }}
        aria-label="Règle temporelle"
      />
    </div>
  );
}
