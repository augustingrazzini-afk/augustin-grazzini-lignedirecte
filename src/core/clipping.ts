import { computePeaks } from './importMedia';

export interface Segment {
  start: number;
  duration: number;
  /** Intensité relative 0 → 1 (0 en découpage régulier). */
  score: number;
}

export interface Activity {
  values: Float32Array;
  perSec: number;
}

const ANALYSIS_RATE = 8000;
const PER_SEC = 4;
const MAX_ANALYSIS_BYTES = 1.2e9;

/**
 * Profil d'activité sonore d'une vidéo (4 mesures par seconde).
 * Le son est décodé en mono 8 kHz — largement suffisant pour mesurer l'intensité et ~12 fois
 * plus léger en mémoire qu'un décodage 48 kHz stéréo, ce qui permet d'analyser de longues vidéos.
 * Renvoie null si la vidéo n'a pas de son exploitable ou est trop lourde.
 */
export async function analyzeActivity(blob: Blob): Promise<Activity | null> {
  if (blob.size > MAX_ANALYSIS_BYTES) return null;
  try {
    const ctx = new OfflineAudioContext(1, 1, ANALYSIS_RATE);
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const values = await computePeaks(buf.getChannelData(0).slice(), buf.sampleRate, PER_SEC);
    let max = 0;
    for (const v of values) if (v > max) max = v;
    return max > 0.005 ? { values, perSec: PER_SEC } : null;
  } catch {
    return null;
  }
}

/** Découpage régulier : `count` extraits de `len` secondes répartis sur toute la vidéo. */
export function regularSegments(duration: number, len: number, count: number): Segment[] {
  if (duration <= len) return [{ start: 0, duration, score: 0 }];
  const n = Math.max(1, Math.min(count, Math.floor(duration / len)));
  const gap = (duration - n * len) / (n + 1);
  return Array.from({ length: n }, (_, i) => ({ start: gap + i * (len + gap), duration: len, score: 0 }));
}

/**
 * Moments forts : on note chaque fenêtre de `len` secondes par son activité sonore moyenne
 * (somme préfixe → O(n)), on garde les meilleures sans chevauchement, puis on décale chaque
 * début vers le creux sonore le plus proche (±1,5 s) pour couper dans une respiration.
 */
export function highlightSegments(activity: Activity, duration: number, len: number, count: number): Segment[] {
  const { values, perSec } = activity;
  if (duration <= len) return [{ start: 0, duration, score: 1 }];
  const win = Math.round(len * perSec);
  const n = Math.min(values.length, Math.floor(duration * perSec));
  if (n <= win) return regularSegments(duration, len, count);
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = (prefix[i] as number) + (values[i] as number);
  const scoreAt = (i: number) => ((prefix[i + win] as number) - (prefix[i] as number)) / win;

  const order = Array.from({ length: n - win + 1 }, (_, i) => i).sort((a, b) => scoreAt(b) - scoreAt(a));
  const picked: number[] = [];
  for (const i of order) {
    if (picked.length >= count) break;
    if (picked.every((p) => Math.abs(p - i) >= win)) picked.push(i);
  }
  const best = picked.length ? scoreAt(picked[0] as number) : 1;
  const radius = Math.round(1.5 * perSec);
  return picked
    .map((i) => {
      let quiet = i;
      for (let j = Math.max(0, i - radius); j <= Math.min(n - win, i + radius); j++) {
        if ((values[j] as number) < (values[quiet] as number)) quiet = j;
      }
      const start = Math.min(quiet / perSec, duration - len);
      return { start: Math.max(0, start), duration: len, score: best > 0 ? scoreAt(i) / best : 0 };
    })
    .sort((a, b) => a.start - b.start);
}
