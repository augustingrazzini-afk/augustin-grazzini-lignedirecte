import { SPEED_CURVES } from './catalog';
import type { Clip, Easing, KeyframeProp } from './types';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function ease(e: Easing, t: number): number {
  const x = clamp01(t);
  if (e === 'easeIn') return x * x * x;
  if (e === 'easeOut') return 1 - Math.pow(1 - x, 3);
  if (e === 'easeInOut') return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  return x;
}

const backOut = (x: number) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
function bounceOut(x: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}

export function baseValue(clip: Clip, prop: KeyframeProp): number {
  return prop === 'volume' ? clip.volume : clip.transform[prop];
}

/** Valeur d'une propriété à l'instant `local` (secondes depuis le début du clip), images clés comprises. */
export function kfValue(clip: Clip, prop: KeyframeProp, local: number): number {
  let prev = null;
  let next = null;
  for (const k of clip.keyframes) {
    if (k.prop !== prop) continue;
    if (k.time <= local && (!prev || k.time > prev.time)) prev = k;
    if (k.time > local && (!next || k.time < next.time)) next = k;
  }
  if (!prev && !next) return baseValue(clip, prop);
  if (!prev) return (next as NonNullable<typeof next>).value;
  if (!next) return prev.value;
  return prev.value + (next.value - prev.value) * ease(next.easing, (local - prev.time) / (next.time - prev.time));
}

export const hasKeyframes = (clip: Clip, prop: KeyframeProp): boolean => clip.keyframes.some((k) => k.prop === prop);

/** Volume effectif : images clés × fondus d'entrée/sortie. */
export function clipGain(clip: Clip, local: number): number {
  let g = kfValue(clip, 'volume', local);
  if (clip.fadeIn > 0) g *= clamp01(local / clip.fadeIn);
  if (clip.fadeOut > 0) g *= clamp01((clip.duration - local) / clip.fadeOut);
  return Math.max(0, g);
}

/* ---------- Courbes de vitesse ---------- */

const TABLE = 128;
interface Curve {
  /** Progression cumulée normalisée (0 → 1) dans la source. */
  progress: Float32Array;
  /** Vitesse relative normalisée (moyenne 1). */
  rate: Float32Array;
}
const curves = new Map<string, Curve>();

function curve(id: string): Curve | null {
  const hit = curves.get(id);
  if (hit) return hit;
  const def = SPEED_CURVES.find((c) => c.id === id);
  if (!def) return null;
  const pts = def.points;
  const rate = new Float32Array(TABLE + 1);
  for (let i = 0; i <= TABLE; i++) {
    const f = (i / TABLE) * (pts.length - 1);
    const a = Math.floor(f);
    rate[i] = (pts[a] as number) + ((pts[Math.min(pts.length - 1, a + 1)] as number) - (pts[a] as number)) * (f - a);
  }
  // Intégration (trapèzes) puis normalisation : la courbe ne change ni la durée ni la portion de source.
  const progress = new Float32Array(TABLE + 1);
  for (let i = 1; i <= TABLE; i++) progress[i] = (progress[i - 1] as number) + ((rate[i - 1] as number) + (rate[i] as number)) / 2 / TABLE;
  const total = progress[TABLE] as number;
  for (let i = 0; i <= TABLE; i++) {
    progress[i] = (progress[i] as number) / total;
    rate[i] = (rate[i] as number) / total;
  }
  const c = { progress, rate };
  curves.set(id, c);
  return c;
}

function sample(arr: Float32Array, u: number): number {
  const f = clamp01(u) * TABLE;
  const a = Math.floor(f);
  return (arr[a] as number) + ((arr[Math.min(TABLE, a + 1)] as number) - (arr[a] as number)) * (f - a);
}

/** Progression dans la source (0 → 1) pour une progression `u` dans le clip. */
export function curveProgress(id: string | undefined, u: number): number {
  const c = id ? curve(id) : null;
  return c ? sample(c.progress, u) : clamp01(u);
}
/** Vitesse relative instantanée (1 = vitesse moyenne du clip). */
export function curveRate(id: string | undefined, u: number): number {
  const c = id ? curve(id) : null;
  return c ? sample(c.rate, u) : 1;
}

/* ---------- Animations d'entrée / sortie / boucle ---------- */

export interface Mods {
  /** Décalages en fraction du canvas. */
  dx: number;
  dy: number;
  scale: number;
  rot: number;
  alpha: number;
  /** Portion de texte révélée (machine à écrire). */
  reveal: number;
}

function applyEnter(m: Mods, type: string, raw: number): void {
  const k = ease('easeOut', raw);
  const inv = 1 - k;
  switch (type) {
    case 'fade': m.alpha *= raw; break;
    case 'zoomin': m.scale *= 0.55 + 0.45 * k; m.alpha *= Math.min(1, raw * 2); break;
    case 'zoomout': m.scale *= 1.7 - 0.7 * k; m.alpha *= Math.min(1, raw * 2); break;
    case 'slideleft': m.dx += inv; break;
    case 'slideright': m.dx -= inv; break;
    case 'slideup': m.dy += inv; break;
    case 'slidedown': m.dy -= inv; break;
    case 'rotate': m.rot -= 90 * inv; m.alpha *= Math.min(1, raw * 2); break;
    case 'pop': m.scale *= Math.max(0, backOut(clamp01(raw))); m.alpha *= Math.min(1, raw * 4); break;
    case 'bounce': m.dy -= (1 - bounceOut(clamp01(raw))) * 0.45; m.alpha *= Math.min(1, raw * 4); break;
    case 'spinzoom': m.rot += 360 * inv; m.scale *= k; break;
    case 'typewriter': m.reveal = Math.min(m.reveal, raw); break;
  }
}

/** Modificateurs de transformation dus aux animations du clip, à l'instant `local`. */
export function animMods(clip: Clip, local: number): Mods {
  const m: Mods = { dx: 0, dy: 0, scale: 1, rot: 0, alpha: 1, reveal: 1 };
  const a = clip.animIn;
  if (a && a.duration > 0 && local < a.duration) applyEnter(m, a.type, local / a.duration);
  const o = clip.animOut;
  const left = clip.duration - local;
  if (o && o.duration > 0 && left < o.duration) applyEnter(m, o.type, left / o.duration);
  const l = clip.animLoop;
  if (l && l.duration > 0) {
    const w = (local / l.duration) * Math.PI * 2;
    switch (l.type) {
      case 'pulse': m.scale *= 1 + 0.07 * Math.sin(w); break;
      case 'wiggle': m.dx += 0.008 * Math.sin(w * 3); m.rot += 2.5 * Math.sin(w * 3 + 1); break;
      case 'float': m.dy += 0.015 * Math.sin(w); break;
      case 'swing': m.rot += 7 * Math.sin(w); break;
      case 'blink': m.alpha *= 0.55 + 0.45 * Math.cos(w); break;
    }
  }
  return m;
}

/** Pseudo-aléatoire déterministe (même image à l'aperçu et à l'export). */
export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
