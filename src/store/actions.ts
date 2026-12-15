import { baseValue, hasKeyframes, kfValue } from '../core/anim';
import { neutralAdjust } from '../core/catalog';
import {
  MIN_CLIP,
  clipEnd,
  clipType,
  coverScale,
  findFreeStart,
  findMedia,
  findTrack,
  isActive,
  isStill,
  mainTrack,
  makeClip,
  makeTextClip,
  neighbourBounds,
  reorderMain,
  snapPoints,
  snapTime,
  sourceSpan,
  splitClip,
  trackAccepts,
  trackWithRoom,
  uid,
} from '../core/project';
import type { Adjust, Clip, KeyframeProp, Project, TextStyle, Transition, Word } from '../core/types';
import { usePlayback } from './playbackStore';
import { useProject } from './projectStore';
import { useSelection } from './selectionStore';
import { useUi } from './uiStore';

const SNAP_PX = 8;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const update = (fn: (p: Project) => Project, history = true) => useProject.getState().update(fn, { history });
const mapClip = (p: Project, id: string, fn: (c: Clip) => Clip): Project => ({ ...p, clips: p.clips.map((c) => (c.id === id ? fn(c) : c)) });
const now = () => usePlayback.getState().time;

function snap(p: Project, excludeId: string, t: number): { time: number; hit: number | null } {
  const ui = useUi.getState();
  if (!ui.snapEnabled) return { time: t, hit: null };
  return snapTime(t, snapPoints(p, [excludeId], now()), SNAP_PX / ui.pxPerSec);
}

/* ---------- Ajout de clips ---------- */

/** Ajoute un média à la timeline (piste par défaut selon son type, ou piste/temps ciblés). */
export function addMediaToTimeline(mediaId: string, target?: { trackId?: string; at?: number }): void {
  let newId: string | null = null;
  update((p) => {
    const media = findMedia(p, mediaId);
    if (!media) return p;
    const wanted = target?.trackId ? findTrack(p, target.trackId) : undefined;
    const kind = wanted && trackAccepts(wanted.kind, media.kind) ? wanted.kind : media.kind === 'audio' ? 'audio' : 'main';
    if (kind === 'main') {
      const track = mainTrack(p);
      if (!track) return p;
      // Sans position cible : ajout en fin de piste principale.
      const clip = makeClip(media, track.id, Number.MAX_SAFE_INTEGER / 2);
      newId = clip.id;
      const next = { ...p, clips: [...p.clips, clip] };
      return target?.at === undefined ? next : reorderMain(next, clip.id, target.at - clip.duration / 2);
    }
    const at = Math.max(0, target?.at ?? now());
    const clip = makeClip(media, '', at);
    let next = p;
    if (wanted && wanted.kind === kind) {
      clip.trackId = wanted.id;
      clip.start = findFreeStart(p, wanted.id, clip.id, at, clip.duration);
    } else {
      const r = trackWithRoom(p, kind, at, clip.duration);
      next = r.project;
      clip.trackId = r.trackId;
    }
    newId = clip.id;
    return { ...next, clips: [...next.clips, clip] };
  });
  if (newId) useSelection.getState().set([newId]);
}

/** Ajoute un texte (ou un sticker) à la tête de lecture, sur une piste texte libre. */
export function addText(style?: Partial<TextStyle>, duration = 3): void {
  let newId: string | null = null;
  update((p) => {
    const at = now();
    const r = trackWithRoom(p, 'text', at, duration);
    const clip = makeTextClip(r.trackId, at, duration, style);
    newId = clip.id;
    return { ...r.project, clips: [...r.project.clips, clip] };
  });
  if (newId) useSelection.getState().set([newId]);
}

export const addSticker = (emoji: string): void =>
  addText({ content: emoji, size: 0.14, strokeWidth: 0, font: 'Inter Variable', weight: 400 });

export interface CaptionSegment {
  start: number;
  end: number;
  words: Word[];
}
/** Sous-titres : un clip texte par segment, tous sur une même piste texte dédiée. */
export function addCaptions(segments: CaptionSegment[], style: Partial<TextStyle>): void {
  if (!segments.length) return;
  update((p) => {
    const first = segments[0] as CaptionSegment;
    const last = segments[segments.length - 1] as CaptionSegment;
    const r = trackWithRoom(p, 'text', first.start, last.end - first.start);
    const clips = segments.map((s) => {
      const clip = makeTextClip(r.trackId, s.start, Math.max(MIN_CLIP, s.end - s.start), { ...style, content: s.words.map((w) => w.text).join(' ') });
      clip.words = s.words.map((w) => ({ text: w.text, start: w.start - s.start, end: w.end - s.start }));
      clip.transform.y = 0.28;
      return clip;
    });
    return { ...r.project, clips: [...r.project.clips, ...clips] };
  });
}

/** Clipping : ajoute en fin de piste principale un extrait [start, start+duration] d'une vidéo. */
export function addSegmentToTimeline(mediaId: string, start: number, duration: number, fill: boolean): void {
  let newId: string | null = null;
  update((p) => {
    const media = findMedia(p, mediaId);
    const track = mainTrack(p);
    if (!media || !track) return p;
    const clip = makeClip(media, track.id, Number.MAX_SAFE_INTEGER / 2);
    clip.trimStart = clamp(start, 0, Math.max(0, media.duration - MIN_CLIP));
    clip.duration = clamp(duration, MIN_CLIP, media.duration - clip.trimStart);
    if (fill) clip.transform.scale = coverScale(p.ratio, media);
    newId = clip.id;
    return { ...p, clips: [...p.clips, clip] };
  });
  if (newId) useSelection.getState().set([newId]);
}

/* ---------- Édition de base ---------- */

/** Coupe à la tête de lecture : les clips sélectionnés, sinon celui de la piste principale. */
export function splitAtPlayhead(): boolean {
  const t = now();
  const sel = useSelection.getState().ids;
  let done = false;
  update((p) => {
    const under = p.clips.filter((c) => isActive(c, t));
    const selected = under.filter((c) => sel.includes(c.id));
    const main = mainTrack(p);
    const targets = selected.length ? selected : under.filter((c) => c.trackId === main?.id);
    const list = targets.length ? targets : under.slice(0, 1);
    let next = p;
    for (const c of list) {
      const r = splitClip(next, c.id, t);
      if (r.rightId) done = true;
      next = r.project;
    }
    return next;
  });
  return done;
}

export function deleteSelected(): void {
  const sel = useSelection.getState().ids;
  if (!sel.length) return;
  update((p) => ({ ...p, clips: p.clips.filter((c) => !sel.includes(c.id)) }));
  useSelection.getState().clear();
}

export function duplicateSelected(): void {
  const sel = useSelection.getState().ids;
  if (!sel.length) return;
  const created: string[] = [];
  update((p) => {
    let next = p;
    for (const id of sel) {
      const c = next.clips.find((x) => x.id === id);
      const track = c && findTrack(next, c.trackId);
      if (!c || !track) continue;
      const copy: Clip = {
        ...c,
        id: uid(),
        transform: { ...c.transform },
        keyframes: c.keyframes.map((k) => ({ ...k, id: uid() })),
        effects: c.effects.map((e) => ({ ...e, id: uid(), params: { ...e.params } })),
        transition: undefined,
      };
      // Piste principale : juste après l'original (le recollage fait le reste) ; sinon premier espace libre.
      copy.start = track.kind === 'main' ? clipEnd(c) - 1e-6 : findFreeStart(next, track.id, copy.id, clipEnd(c), c.duration);
      created.push(copy.id);
      next = { ...next, clips: [...next.clips, copy] };
    }
    return next;
  });
  if (created.length) useSelection.getState().set(created);
}

/** Déplacement pendant un glisser (transitoire : l'historique est géré par begin/endGesture). */
export function moveClip(id: string, trackId: string, desiredStart: number): void {
  let line: number | null = null;
  update((p) => {
    const clip = p.clips.find((c) => c.id === id);
    const type = clip && clipType(p, clip);
    if (!clip || !type) return p;
    const wanted = findTrack(p, trackId);
    // Un son détaché d'une vidéo reste sur les pistes audio.
    const track = wanted && trackAccepts(wanted.kind, type) ? wanted : findTrack(p, clip.trackId);
    if (!track) return p;
    if (track.kind === 'main') return reorderMain(p, id, Math.max(0, desiredStart));
    let start = Math.max(0, desiredStart);
    const a = snap(p, id, start);
    const b = snap(p, id, start + clip.duration);
    if (a.hit !== null && (b.hit === null || Math.abs(a.time - start) <= Math.abs(b.time - (start + clip.duration)))) {
      start = a.time;
      line = a.hit;
    } else if (b.hit !== null) {
      start = b.time - clip.duration;
      line = b.hit;
    }
    const free = findFreeStart(p, track.id, id, start, clip.duration);
    if (Math.abs(free - start) > 1e-6) line = null;
    if (free === clip.start && track.id === clip.trackId) return p;
    return mapClip(p, id, (c) => ({ ...c, trackId: track.id, start: free, transition: undefined }));
  });
  useUi.getState().set({ snapLine: line });
}

/** Trim par une poignée. `orig` = clip au début du geste, `dt` = déplacement en secondes. */
export function trimClip(id: string, edge: 'l' | 'r', orig: Clip, dt: number): void {
  let line: number | null = null;
  update((p) => {
    const cur = p.clips.find((c) => c.id === id);
    const track = cur && findTrack(p, cur.trackId);
    if (!cur || !track) return p;
    const media = findMedia(p, cur.mediaId);
    const isMain = track.kind === 'main';
    const still = isStill(p, cur) || !media;
    const bounds = isMain ? { min: 0, max: Infinity } : neighbourBounds(p, orig);
    // Marge disponible dans la source de chaque côté (en secondes de timeline).
    const head = still ? Infinity : orig.trimStart / orig.speed;
    const tail = still || !media ? Infinity : (media.duration - orig.trimStart - sourceSpan(orig)) / orig.speed;
    // En lecture inversée, le début du clip montre la FIN de la source : les marges s'échangent.
    const [roomL, roomR] = orig.reversed ? [tail, head] : [head, tail];
    let dL = 0;
    let dR = 0;
    if (edge === 'r') {
      let end = orig.start + orig.duration + dt;
      if (!isMain) {
        const s = snap(p, id, end);
        end = Math.min(s.time, bounds.max);
        line = s.hit;
      }
      dR = clamp(end - (orig.start + orig.duration), MIN_CLIP - orig.duration, roomR);
      if (Math.abs(orig.start + orig.duration + dR - end) > 1e-6) line = null;
    } else {
      let d = dt;
      if (!isMain) {
        const s = snap(p, id, orig.start + d);
        d = s.time - orig.start;
        line = s.hit;
      }
      dL = clamp(d, Math.max(-roomL, isMain ? -Infinity : bounds.min - orig.start), orig.duration - MIN_CLIP);
      if (Math.abs(dL - d) > 1e-6) line = null;
    }
    const duration = orig.duration - dL + dR;
    // Source consommée côté « bas » : bord gauche en lecture normale, bord droit en inversé.
    const cutLow = orig.reversed ? -dR : dL;
    return mapClip(p, id, (c) => ({
      ...c,
      start: isMain ? c.start : orig.start + dL,
      duration,
      trimStart: still ? 0 : Math.max(0, orig.trimStart + cutLow * orig.speed),
      // Les images clés et les mots suivent le contenu quand le bord gauche bouge.
      keyframes: dL ? orig.keyframes.map((k) => ({ ...k, time: k.time - dL })) : c.keyframes,
      words: dL && orig.words ? orig.words.map((w) => ({ ...w, start: w.start - dL, end: w.end - dL })) : c.words,
    }));
  });
  useUi.getState().set({ snapLine: line });
}

export function patchClip(id: string, patch: Partial<Clip>, history = true): void {
  update((p) => mapClip(p, id, (c) => ({ ...c, ...patch })), history);
}

export const patchText = (id: string, patch: Partial<TextStyle>, history = true): void =>
  update((p) => mapClip(p, id, (c) => (c.text ? { ...c, text: { ...c.text, ...patch } } : c)), history);

/** Texte d'un sous-titre modifié : les mots sont re-répartis régulièrement sur la durée du clip. */
export function setTextContent(id: string, content: string): void {
  update((p) =>
    mapClip(p, id, (c) => {
      if (!c.text) return c;
      const next = { ...c, text: { ...c.text, content } };
      if (!c.words) return next;
      const tokens = content.split(/\s+/).filter(Boolean);
      const step = c.duration / Math.max(1, tokens.length);
      return { ...next, words: tokens.map((text, i) => ({ text, start: i * step, end: (i + 1) * step })) };
    }),
  );
}

export const patchAdjust = (id: string, patch: Partial<Adjust>, history = true): void =>
  update((p) => mapClip(p, id, (c) => ({ ...c, adjust: { ...neutralAdjust(), ...c.adjust, ...patch } })), history);

export function patchTrack(id: string, patch: { muted?: boolean; hidden?: boolean }): void {
  update((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
}

/** Retire un média de la bibliothèque ainsi que ses clips (annulable : le fichier reste en cache). */
export function removeMedia(mediaId: string): void {
  update((p) => ({
    ...p,
    media: p.media.filter((m) => m.id !== mediaId),
    clips: p.clips.filter((c) => c.mediaId !== mediaId),
    bgMediaId: p.bgMediaId === mediaId ? undefined : p.bgMediaId,
    bgMode: p.bgMediaId === mediaId ? 'color' : p.bgMode,
  }));
}

/* ---------- Images clés ---------- */

const KF_EPS = 0.04;
const localTime = (c: Clip) => clamp(now() - c.start, 0, c.duration);

/**
 * Modifie une propriété animable. Si elle possède des images clés, la valeur est écrite dans
 * l'image clé située sous la tête de lecture (créée au besoin) ; sinon c'est la valeur de base.
 */
export function setAnimatable(id: string, prop: KeyframeProp, value: number, history = true): void {
  update(
    (p) =>
      mapClip(p, id, (c) => {
        if (!hasKeyframes(c, prop)) return prop === 'volume' ? { ...c, volume: value } : { ...c, transform: { ...c.transform, [prop]: value } };
        const t = localTime(c);
        const hit = c.keyframes.find((k) => k.prop === prop && Math.abs(k.time - t) < KF_EPS);
        const keyframes = hit
          ? c.keyframes.map((k) => (k === hit ? { ...k, value } : k))
          : [...c.keyframes, { id: uid(), prop, time: t, value, easing: 'easeInOut' as const }];
        return { ...c, keyframes };
      }),
    history,
  );
}

/** Ajoute ou retire l'image clé d'une propriété sous la tête de lecture. */
export function toggleKeyframe(id: string, prop: KeyframeProp): void {
  update((p) =>
    mapClip(p, id, (c) => {
      const t = localTime(c);
      const hit = c.keyframes.find((k) => k.prop === prop && Math.abs(k.time - t) < KF_EPS);
      if (hit) {
        const keyframes = c.keyframes.filter((k) => k !== hit);
        // Dernière image clé retirée : sa valeur devient la valeur de base.
        if (keyframes.some((k) => k.prop === prop)) return { ...c, keyframes };
        return prop === 'volume' ? { ...c, keyframes, volume: hit.value } : { ...c, keyframes, transform: { ...c.transform, [prop]: hit.value } };
      }
      const value = hasKeyframes(c, prop) ? kfValue(c, prop, t) : baseValue(c, prop);
      return { ...c, keyframes: [...c.keyframes, { id: uid(), prop, time: t, value, easing: 'easeInOut' as const }] };
    }),
  );
}

/* ---------- Vitesse, inversion, remplacement ---------- */

/** Change la vitesse en conservant la portion de source : la durée du clip s'adapte. */
export function setSpeed(id: string, speed: number, history = true): void {
  update((p) => {
    const c = p.clips.find((x) => x.id === id);
    const track = c && findTrack(p, c.trackId);
    if (!c || !track || isStill(p, c)) return p;
    const span = sourceSpan(c);
    let duration = Math.max(MIN_CLIP, span / clamp(speed, 0.1, 10));
    // Hors piste magnétique, on ne déborde pas sur le clip suivant.
    if (track.kind !== 'main') duration = Math.min(duration, neighbourBounds(p, c).max - c.start);
    const ratio = duration / c.duration;
    return mapClip(p, id, (x) => ({
      ...x,
      duration,
      speed: span / duration,
      keyframes: x.keyframes.map((k) => ({ ...k, time: k.time * ratio })),
    }));
  }, history);
}

export const toggleReverse = (id: string): void => update((p) => mapClip(p, id, (c) => ({ ...c, reversed: !c.reversed })));

/** Remplace la source d'un clip en gardant sa place, sa durée (si possible) et ses réglages. */
export function replaceMedia(id: string, mediaId: string): void {
  update((p) => {
    const media = findMedia(p, mediaId);
    if (!media) return p;
    return mapClip(p, id, (c) => ({
      ...c,
      mediaId,
      trimStart: 0,
      speedCurve: undefined,
      duration: media.kind === 'image' ? c.duration : Math.min(c.duration, Math.max(MIN_CLIP, media.duration / c.speed)),
    }));
  });
}

/** Détache le son d'une vidéo : copie sur une piste audio, et coupe le son de l'original. */
export function detachAudio(id: string): void {
  let newId: string | null = null;
  update((p) => {
    const c = p.clips.find((x) => x.id === id);
    if (!c || clipType(p, c) !== 'video') return p;
    const r = trackWithRoom(p, 'audio', c.start, c.duration);
    const audio: Clip = {
      ...c,
      id: uid(),
      trackId: r.trackId,
      keyframes: c.keyframes.filter((k) => k.prop === 'volume').map((k) => ({ ...k, id: uid() })),
      effects: [],
      transition: undefined,
      animIn: undefined,
      animOut: undefined,
      animLoop: undefined,
      mask: undefined,
      chroma: undefined,
    };
    newId = audio.id;
    const muted = mapClip(r.project, id, (x) => ({ ...x, muted: true }));
    return { ...muted, clips: [...muted.clips, audio] };
  });
  if (newId) useSelection.getState().set([newId]);
}

/* ---------- Transitions, effets ---------- */

export const setTransition = (id: string, transition: Transition | undefined, history = true): void =>
  update((p) => mapClip(p, id, (c) => ({ ...c, transition })), history);

/** Active/désactive un effet sur un clip. */
export function toggleEffect(id: string, type: string): void {
  update((p) =>
    mapClip(p, id, (c) => ({
      ...c,
      effects: c.effects.some((e) => e.type === type) ? c.effects.filter((e) => e.type !== type) : [...c.effects, { id: uid(), type, params: { amount: 0.6 } }],
    })),
  );
}

export const setEffectAmount = (id: string, type: string, amount: number, history = true): void =>
  update((p) => mapClip(p, id, (c) => ({ ...c, effects: c.effects.map((e) => (e.type === type ? { ...e, params: { ...e.params, amount } } : e)) })), history);

/* ---------- Marqueurs ---------- */

export function toggleMarker(): void {
  const t = now();
  update((p) => {
    const near = p.markers.find((m) => Math.abs(m - t) < 0.05);
    return { ...p, markers: near !== undefined ? p.markers.filter((m) => m !== near) : [...p.markers, t].sort((a, b) => a - b) };
  });
}

export const setMarkers = (markers: number[]): void => update((p) => ({ ...p, markers: [...markers].sort((a, b) => a - b) }));

/** Insère des clips déjà construits (ex. découpe des silences) à la place d'un clip. */
export function replaceClip(id: string, clips: Clip[]): void {
  update((p) => ({ ...p, clips: p.clips.flatMap((c) => (c.id === id ? clips : [c])) }));
  useSelection.getState().set(clips.map((c) => c.id));
}

/** Insère un clip image juste après la coupe à la tête de lecture (arrêt sur image). */
export function insertFreeze(clipId: string, imageMediaId: string, duration: number): void {
  const t = now();
  let newId: string | null = null;
  update((p) => {
    const media = findMedia(p, imageMediaId);
    const src = p.clips.find((c) => c.id === clipId);
    const track = src && findTrack(p, src.trackId);
    if (!media || !src || !track) return p;
    const split = splitClip(p, clipId, t).project;
    const still = makeClip(media, track.id, t - 1e-6);
    still.duration = duration;
    still.transform = { ...src.transform };
    still.adjust = src.adjust;
    still.filter = src.filter;
    still.filterAmount = src.filterAmount;
    newId = still.id;
    if (track.kind === 'main') return { ...split, clips: [...split.clips, still] };
    // Hors piste magnétique : on décale la moitié droite pour faire de la place.
    const right = split.clips.find((c) => c.trackId === track.id && Math.abs(c.start - t) < 1e-6 && c.id !== clipId);
    still.start = t;
    const shifted = split.clips.map((c) => (c.trackId === track.id && c.start >= t - 1e-6 && (right ? c.start >= right.start - 1e-6 : false) ? { ...c, start: c.start + duration } : c));
    return { ...split, clips: [...shifted, still] };
  });
  if (newId) useSelection.getState().set([newId]);
}
