import { curveProgress } from './anim';
import { defaultText } from './catalog';
import type { Clip, MediaAsset, Project, ProjectSummary, Ratio, TextStyle, Track, TrackKind, Transform, Transition } from './types';

export const RATIOS: Ratio[] = ['9:16', '16:9', '1:1', '4:5', '3:4'];
export const MIN_CLIP = 0.1;
export const IMAGE_DEFAULT_DURATION = 5;

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 14);

export function ratioValue(r: Ratio): number {
  const [w, h] = r.split(':').map(Number) as [number, number];
  return w / h;
}

/** Taille en pixels (paire, exigé par H.264) pour un petit côté donné. */
export function ratioSize(r: Ratio, shortSide: number): { width: number; height: number } {
  const a = ratioValue(r);
  const even = (n: number) => Math.round(n / 2) * 2;
  return a >= 1
    ? { width: even(shortSide * a), height: even(shortSide) }
    : { width: even(shortSide), height: even(shortSide / a) };
}

export const defaultTransform = (): Transform => ({ x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });

const TRACK_NAME: Record<TrackKind, string> = { text: 'Texte', overlay: 'Calque', main: 'Vidéo', audio: 'Audio' };
export const newTrack = (kind: TrackKind): Track => ({ id: uid(), kind, name: TRACK_NAME[kind], muted: false, hidden: false });

export function createProject(name: string, ratio: Ratio): Project {
  const now = Date.now();
  return {
    id: uid(),
    name,
    createdAt: now,
    updatedAt: now,
    ratio,
    fps: 30,
    background: '#000000',
    bgMode: 'color',
    bgBlur: 0.6,
    markers: [],
    tracks: [newTrack('text'), newTrack('overlay'), newTrack('main'), newTrack('audio')],
    clips: [],
    media: [],
  };
}

/** Met à niveau un projet enregistré par une version antérieure (champs ajoutés depuis). */
export function migrate(raw: Project): Project {
  const p: Project = { ...raw, bgMode: raw.bgMode ?? 'color', bgBlur: raw.bgBlur ?? 0.6, markers: raw.markers ?? [] };
  if (!p.tracks.some((t) => t.kind === 'text')) p.tracks = [newTrack('text'), ...p.tracks];
  p.clips = p.clips.map((c) => ({ ...c, kind: c.kind ?? 'media', fadeIn: c.fadeIn ?? 0, fadeOut: c.fadeOut ?? 0, reversed: c.reversed ?? false }));
  return p;
}

export const clipEnd = (c: Clip): number => c.start + c.duration;

export function projectDuration(p: Project): number {
  let d = 0;
  for (const c of p.clips) d = Math.max(d, clipEnd(c));
  return d;
}

export function summarize(p: Project): ProjectSummary {
  return { id: p.id, name: p.name, ratio: p.ratio, updatedAt: p.updatedAt, duration: projectDuration(p), clipCount: p.clips.length, isTemplate: !!p.isTemplate };
}

export const findMedia = (p: Project, id: string): MediaAsset | undefined => p.media.find((m) => m.id === id);
export const findTrack = (p: Project, id: string): Track | undefined => p.tracks.find((t) => t.id === id);
export const mainTrack = (p: Project): Track | undefined => p.tracks.find((t) => t.kind === 'main');

export type ClipType = 'video' | 'image' | 'audio' | 'text';

/** Nature d'un clip pour le montage. Tout ce qui est posé sur une piste audio est traité comme du son. */
export function clipType(p: Project, c: Clip): ClipType | null {
  if (c.kind === 'text') return 'text';
  const m = findMedia(p, c.mediaId);
  if (!m) return null;
  return findTrack(p, c.trackId)?.kind === 'audio' ? 'audio' : m.kind;
}

/** Quel type de clip une piste accepte. */
export function trackAccepts(kind: TrackKind, type: ClipType): boolean {
  if (kind === 'audio') return type === 'audio';
  if (kind === 'text') return type === 'text';
  return type === 'video' || type === 'image';
}

/** Clip sans durée propre (image, texte) : peut être étiré librement. */
export const isStill = (p: Project, c: Clip): boolean => c.kind === 'text' || findMedia(p, c.mediaId)?.kind === 'image';

/** Portion de source couverte par le clip, en secondes. */
export const sourceSpan = (c: Clip): number => c.duration * c.speed;

/**
 * Temps dans le média source correspondant au temps timeline `t`.
 * Tient compte de la vitesse, de la courbe de vitesse et de la lecture inversée.
 */
export function sourceTime(c: Clip, t: number): number {
  const u = c.duration > 0 ? Math.min(1, Math.max(0, (t - c.start) / c.duration)) : 0;
  const prog = curveProgress(c.speedCurve, u);
  return c.trimStart + sourceSpan(c) * (c.reversed ? 1 - prog : prog);
}

export const isActive = (c: Clip, t: number): boolean => t >= c.start && t < clipEnd(c);

/**
 * Piste magnétique : recolle les clips de la piste principale bout à bout depuis 0,
 * dans l'ordre de leur `start`. Appelé après chaque mutation (voir store).
 */
export function packMain(p: Project): Project {
  const main = mainTrack(p);
  if (!main) return p;
  const mains = p.clips.filter((c) => c.trackId === main.id).sort((a, b) => a.start - b.start);
  let cursor = 0;
  let changed = false;
  const next = new Map<string, number>();
  for (const c of mains) {
    if (Math.abs(c.start - cursor) > 1e-9) changed = true;
    next.set(c.id, cursor);
    cursor += c.duration;
  }
  if (!changed) return p;
  return { ...p, clips: p.clips.map((c) => (next.has(c.id) ? { ...c, start: next.get(c.id) as number } : c)) };
}

/**
 * Déplacement sur la piste magnétique : on calcule l'index d'insertion à partir du
 * centre du clip déplacé comparé aux centres des autres clips (une fois recollés sans lui).
 */
export function reorderMain(p: Project, clipId: string, desiredStart: number): Project {
  const main = mainTrack(p);
  const moving = p.clips.find((c) => c.id === clipId);
  if (!main || !moving) return p;
  const others = p.clips.filter((c) => c.trackId === main.id && c.id !== clipId).sort((a, b) => a.start - b.start);
  const center = desiredStart + moving.duration / 2;
  let cursor = 0;
  let index = 0;
  for (const o of others) {
    if (cursor + o.duration / 2 < center) index++;
    cursor += o.duration;
  }
  const order = [...others.slice(0, index), { ...moving, trackId: main.id }, ...others.slice(index)];
  const starts = new Map<string, number>();
  cursor = 0;
  for (const c of order) {
    starts.set(c.id, cursor);
    cursor += c.duration;
  }
  return {
    ...p,
    clips: p.clips.map((c) => (starts.has(c.id) ? { ...c, trackId: main.id, start: starts.get(c.id) as number } : c)),
  };
}

/** Sur une piste libre : position sans chevauchement la plus proche de `desired`. */
export function findFreeStart(p: Project, trackId: string, selfId: string, desired: number, duration: number): number {
  const others = p.clips.filter((c) => c.trackId === trackId && c.id !== selfId).sort((a, b) => a.start - b.start);
  const eps = 1e-6;
  const free = (s: number) => s >= -eps && others.every((o) => s + duration <= o.start + eps || s >= clipEnd(o) - eps);
  const want = Math.max(0, desired);
  if (free(want)) return want;
  let best = Infinity;
  let bestDist = Infinity;
  for (const o of others) {
    for (const cand of [clipEnd(o), o.start - duration]) {
      if (cand < 0 || !free(cand)) continue;
      const d = Math.abs(cand - want);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
  }
  return Number.isFinite(best) ? Math.max(0, best) : want;
}

/** Bornes libres autour d'un clip sur une piste non magnétique (pour le trim). */
export function neighbourBounds(p: Project, clip: Clip): { min: number; max: number } {
  let min = 0;
  let max = Infinity;
  for (const o of p.clips) {
    if (o.trackId !== clip.trackId || o.id === clip.id) continue;
    if (clipEnd(o) <= clip.start + 1e-6) min = Math.max(min, clipEnd(o));
    if (o.start >= clipEnd(clip) - 1e-6) max = Math.min(max, o.start);
  }
  return { min, max };
}

/** Points d'aimantation : 0, tête de lecture, marqueurs, bords de tous les autres clips. */
export function snapPoints(p: Project, excludeIds: string[], playhead: number): number[] {
  const pts = [0, playhead, ...p.markers];
  for (const c of p.clips) {
    if (excludeIds.includes(c.id)) continue;
    pts.push(c.start, clipEnd(c));
  }
  return pts;
}

export function snapTime(t: number, points: number[], threshold: number): { time: number; hit: number | null } {
  let best: number | null = null;
  let dist = threshold;
  for (const pt of points) {
    const d = Math.abs(pt - t);
    if (d <= dist) {
      dist = d;
      best = pt;
    }
  }
  return best === null ? { time: t, hit: null } : { time: best, hit: best };
}

const clipDefaults = () => ({
  trimStart: 0,
  speed: 1,
  volume: 1,
  muted: false,
  transform: defaultTransform(),
  keyframes: [],
  effects: [],
  fadeIn: 0,
  fadeOut: 0,
  reversed: false,
});

export function makeClip(media: MediaAsset, trackId: string, start: number): Clip {
  return {
    ...clipDefaults(),
    id: uid(),
    kind: 'media',
    trackId,
    mediaId: media.id,
    start,
    duration: media.kind === 'image' ? IMAGE_DEFAULT_DURATION : Math.max(MIN_CLIP, media.duration),
  };
}

export function makeTextClip(trackId: string, start: number, duration: number, style?: Partial<TextStyle>): Clip {
  return { ...clipDefaults(), id: uid(), kind: 'text', trackId, mediaId: '', start, duration, text: { ...defaultText(), ...style } };
}

/**
 * Renvoie une piste du type voulu ayant de la place sur [start, start+duration] ;
 * en crée une nouvelle si toutes sont occupées (texte/calques : au-dessus ; audio : en dessous).
 */
export function trackWithRoom(p: Project, kind: TrackKind, start: number, duration: number): { project: Project; trackId: string } {
  const eps = 1e-6;
  for (const t of kind === 'audio' ? p.tracks : [...p.tracks].reverse()) {
    if (t.kind !== kind) continue;
    const busy = p.clips.some((c) => c.trackId === t.id && c.start < start + duration - eps && clipEnd(c) > start + eps);
    if (!busy) return { project: p, trackId: t.id };
  }
  const t = newTrack(kind);
  const first = p.tracks.findIndex((x) => x.kind === kind);
  const tracks = [...p.tracks];
  if (kind === 'audio') tracks.push(t);
  else tracks.splice(first < 0 ? 0 : first, 0, t);
  return { project: { ...p, tracks }, trackId: t.id };
}

/** Supprime les pistes vides en trop (on garde toujours au moins une piste par type). */
export function pruneTracks(p: Project): Project {
  const used = new Set(p.clips.map((c) => c.trackId));
  const kept: Track[] = [];
  for (const kind of ['text', 'overlay', 'main', 'audio'] as const) {
    const all = p.tracks.filter((t) => t.kind === kind);
    const live = all.filter((t) => used.has(t.id));
    kept.push(...(live.length ? live : all.slice(-1)));
  }
  if (kept.length === p.tracks.length) return p;
  const ids = new Set(kept.map((t) => t.id));
  return { ...p, tracks: p.tracks.filter((t) => ids.has(t.id)) };
}

/** Coupe un clip en deux à l'instant timeline `t`. Renvoie le projet et l'id de la partie droite. */
export function splitClip(p: Project, clipId: string, t: number): { project: Project; rightId: string | null } {
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || t <= c.start + MIN_CLIP / 2 || t >= clipEnd(c) - MIN_CLIP / 2) return { project: p, rightId: null };
  const leftDur = t - c.start;
  const rightDur = c.duration - leftDur;
  // Position de la coupe dans la source : avec une courbe de vitesse ou en lecture inversée, ce
  // n'est plus proportionnel. On « fige » alors la vitesse moyenne de chaque moitié.
  const cut = sourceTime(c, t);
  const lo = c.trimStart;
  const hi = c.trimStart + sourceSpan(c);
  const [lSrc, rSrc] = c.reversed ? [[cut, hi], [lo, cut]] : [[lo, cut], [cut, hi]];
  const part = (src: number[], dur: number) => ({ trimStart: src[0] as number, speed: Math.max(0.01, ((src[1] as number) - (src[0] as number)) / dur) });
  const still = isStill(p, c);
  const left: Clip = {
    ...c,
    ...(still ? {} : part(lSrc as number[], leftDur)),
    duration: leftDur,
    speedCurve: undefined,
    keyframes: c.keyframes.filter((k) => k.time <= leftDur),
    words: c.words?.filter((w) => w.start < leftDur),
    animOut: undefined,
    transition: undefined,
    fadeOut: 0,
  };
  const right: Clip = {
    ...c,
    ...(still ? {} : part(rSrc as number[], rightDur)),
    id: uid(),
    start: t,
    duration: rightDur,
    speedCurve: undefined,
    transform: { ...c.transform },
    keyframes: c.keyframes.filter((k) => k.time > leftDur).map((k) => ({ ...k, id: uid(), time: k.time - leftDur })),
    words: c.words?.filter((w) => w.start >= leftDur).map((w) => ({ ...w, start: w.start - leftDur, end: w.end - leftDur })),
    effects: c.effects.map((e) => ({ ...e, id: uid(), params: { ...e.params } })),
    animIn: undefined,
    fadeIn: 0,
  };
  for (const half of [left, right]) {
    if (half.text && half.words) half.text = { ...half.text, content: half.words.map((w) => w.text).join(' ') };
  }
  const clips = p.clips.flatMap((x) => (x.id === clipId ? [left, right] : [x]));
  return { project: { ...p, clips }, rightId: right.id };
}

/* ---------- Clips visibles à un instant (transitions comprises) ---------- */

export const MAX_TRANSITION = 2;
export const transitionDuration = (t: Transition, a: Clip, b: Clip): number => Math.max(0.05, Math.min(t.duration, a.duration, b.duration, MAX_TRANSITION));

export interface VisibleClip {
  clip: Clip;
  track: Track;
  /** Temps timeline auquel échantillonner le clip (figé sur sa première/dernière image pendant une transition). */
  sample: number;
  /** Transition en cours : progression 0 → 1 et rôle du clip (sortant / entrant). */
  tr?: { type: Transition['type']; p: number; role: 'out' | 'in' };
}

/**
 * Liste, de bas en haut, des clips à dessiner à l'instant `t`.
 * Sur la piste principale, une transition occupe la fenêtre [coupe − d/2, coupe + d/2] : le clip
 * sortant y est prolongé par sa dernière image et le clip entrant précédé de sa première image,
 * ce qui évite de raccourcir le montage ou d'exiger des marges dans les sources.
 */
export function visibleClips(p: Project, t: number): VisibleClip[] {
  const out: VisibleClip[] = [];
  for (let i = p.tracks.length - 1; i >= 0; i--) {
    const track = p.tracks[i] as Track;
    if (track.kind === 'audio' || track.hidden) continue;
    if (track.kind !== 'main') {
      for (const clip of p.clips) if (clip.trackId === track.id && isActive(clip, t)) out.push({ clip, track, sample: t });
      continue;
    }
    const mains = p.clips.filter((c) => c.trackId === track.id).sort((a, b) => a.start - b.start);
    const idx = mains.findIndex((c) => isActive(c, t));
    const cur = mains[idx];
    if (!cur) continue;
    const next = mains[idx + 1];
    const prev = mains[idx - 1];
    if (cur.transition && next) {
      const d = transitionDuration(cur.transition, cur, next);
      const from = clipEnd(cur) - d / 2;
      if (t >= from) {
        const tr = { type: cur.transition.type, p: (t - from) / d };
        out.push({ clip: cur, track, sample: t, tr: { ...tr, role: 'out' } }, { clip: next, track, sample: next.start, tr: { ...tr, role: 'in' } });
        continue;
      }
    }
    if (prev?.transition) {
      const d = transitionDuration(prev.transition, prev, cur);
      if (t < cur.start + d / 2) {
        const tr = { type: prev.transition.type, p: 0.5 + (t - cur.start) / d };
        out.push({ clip: prev, track, sample: clipEnd(prev) - 0.034, tr: { ...tr, role: 'out' } }, { clip: cur, track, sample: t, tr: { ...tr, role: 'in' } });
        continue;
      }
    }
    out.push({ clip: cur, track, sample: t });
  }
  return out;
}

export function formatTimecode(t: number): string {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const cs = Math.floor((s * 100) % 100);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(m)}:${pad(sec)}.${pad(cs)}`;
}

export function formatDuration(t: number): string {
  const s = Math.max(0, Math.round(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Facteur d'échelle pour qu'un média REMPLISSE le cadre (recadrage centré) au lieu d'y tenir en entier. */
export function coverScale(ratio: Ratio, media: Pick<MediaAsset, 'width' | 'height'>): number {
  if (media.width <= 0 || media.height <= 0) return 1;
  const a = ratioValue(ratio);
  const m = media.width / media.height;
  return Math.max(a / m, m / a);
}
