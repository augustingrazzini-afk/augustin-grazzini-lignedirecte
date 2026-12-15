import { computePeaks } from './importMedia';
import { MIN_CLIP, clipType, sourceSpan, uid } from './project';
import type { Clip } from './types';
import { replaceClip, setMarkers } from '../store/actions';
import { useMedia } from '../store/mediaStore';
import { useProject } from '../store/projectStore';
import { toast } from '../store/toastStore';

const RATE = 8000;
const PER_SEC = 20;
const cache = new Map<string, Float32Array | null>();

/** Niveau sonore d'un média, 20 mesures par seconde (décodage mono 8 kHz, mis en cache). */
async function levels(mediaId: string): Promise<Float32Array | null> {
  if (cache.has(mediaId)) return cache.get(mediaId) ?? null;
  const blob = useMedia.getState().resources[mediaId]?.blob;
  let out: Float32Array | null = null;
  try {
    if (blob && blob.size < 1.2e9) {
      const buf = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer());
      out = await computePeaks(buf.getChannelData(0).slice(), buf.sampleRate, PER_SEC);
    }
  } catch {
    out = null;
  }
  cache.set(mediaId, out);
  return out;
}

const MIN_SILENCE = 0.45;
const PADDING = 0.08;

/**
 * Suppression des silences (« jump cut ») : repère dans la source les passages dont le niveau
 * reste sous 6 % du maximum pendant au moins 0,45 s, puis remplace le clip par la suite des
 * passages sonores, recollés bout à bout (avec une petite marge pour ne pas manger les mots).
 */
export async function removeSilences(clipId: string): Promise<void> {
  const project = useProject.getState().project;
  const clip = project?.clips.find((c) => c.id === clipId);
  if (!project || !clip) return;
  const type = clipType(project, clip);
  if ((type !== 'video' && type !== 'audio') || clip.reversed || clip.speedCurve) {
    toast.info('Disponible sur un clip vidéo ou audio, sans courbe de vitesse ni lecture inversée.');
    return;
  }
  const lv = await levels(clip.mediaId);
  if (!lv) return toast.error('Analyse du son impossible sur ce clip.');
  const from = Math.floor(clip.trimStart * PER_SEC);
  const to = Math.min(lv.length, Math.ceil((clip.trimStart + sourceSpan(clip)) * PER_SEC));
  let max = 0;
  for (let i = from; i < to; i++) max = Math.max(max, lv[i] as number);
  if (max < 0.01) return toast.info('Ce clip est entièrement silencieux.');
  const threshold = max * 0.06;

  // Plages sonores [début, fin] en secondes de source.
  const keep: [number, number][] = [];
  let runStart = -1;
  let quiet = 0;
  for (let i = from; i <= to; i++) {
    const loud = i < to && (lv[i] as number) > threshold;
    if (loud) {
      if (runStart < 0) runStart = i;
      quiet = 0;
    } else if (runStart >= 0) {
      quiet++;
      if (quiet >= MIN_SILENCE * PER_SEC || i === to) {
        keep.push([runStart / PER_SEC - PADDING, (i - quiet + 1) / PER_SEC + PADDING]);
        runStart = -1;
        quiet = 0;
      }
    }
  }
  const lo = clip.trimStart;
  const hi = clip.trimStart + sourceSpan(clip);
  const parts = keep.map(([a, b]) => [Math.max(lo, a), Math.min(hi, b)] as const).filter(([a, b]) => b - a >= MIN_CLIP);
  if (parts.length <= 1 && parts[0] && parts[0][1] - parts[0][0] > sourceSpan(clip) - 0.2) return toast.info('Aucun silence à retirer.');

  let cursor = clip.start;
  const clips: Clip[] = parts.map(([a, b], i) => {
    const duration = (b - a) / clip.speed;
    const part: Clip = {
      ...clip,
      id: i === 0 ? clip.id : uid(),
      start: cursor,
      trimStart: a,
      duration,
      keyframes: [],
      transform: { ...clip.transform },
      effects: clip.effects.map((e) => ({ ...e, id: uid(), params: { ...e.params } })),
      transition: undefined,
      animIn: i === 0 ? clip.animIn : undefined,
      animOut: i === parts.length - 1 ? clip.animOut : undefined,
      fadeIn: 0,
      fadeOut: 0,
    };
    cursor += duration;
    return part;
  });
  replaceClip(clipId, clips);
  const saved = clip.duration - (cursor - clip.start);
  toast.success(`${clips.length} passages gardés, ${saved.toFixed(1)} s de silence retirées`);
}

/**
 * Détection des battements : pics d'énergie nettement au-dessus de la moyenne locale,
 * espacés d'au moins 0,25 s. Les temps trouvés deviennent des marqueurs (aimantés).
 */
export async function detectBeats(clipId: string): Promise<void> {
  const project = useProject.getState().project;
  const clip = project?.clips.find((c) => c.id === clipId);
  if (!project || !clip || clip.kind !== 'media') return;
  const lv = await levels(clip.mediaId);
  if (!lv) return toast.error('Analyse du son impossible sur ce clip.');
  const from = Math.floor(clip.trimStart * PER_SEC);
  const to = Math.min(lv.length, Math.ceil((clip.trimStart + sourceSpan(clip)) * PER_SEC));
  const win = PER_SEC; // ± 1 s
  const beats: number[] = [];
  let last = -Infinity;
  for (let i = from + 1; i < to - 1; i++) {
    const v = lv[i] as number;
    if (v <= (lv[i - 1] as number) || v < (lv[i + 1] as number)) continue;
    let sum = 0;
    let n = 0;
    for (let j = Math.max(from, i - win); j < Math.min(to, i + win); j++) {
      sum += lv[j] as number;
      n++;
    }
    const src = i / PER_SEC;
    if (v > (sum / n) * 1.35 && v > 0.05 && src - last >= 0.25) {
      beats.push(clip.start + (src - clip.trimStart) / clip.speed);
      last = src;
    }
  }
  if (!beats.length) return toast.info('Aucun battement net détecté.');
  setMarkers([...new Set([...project.markers, ...beats.map((b) => Math.round(b * 100) / 100)])]);
  toast.success(`${beats.length} marqueurs placés sur les battements`);
}
