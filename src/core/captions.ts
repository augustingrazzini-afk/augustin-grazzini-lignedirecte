import type { CaptionSegment } from '../store/actions';
import { useMedia } from '../store/mediaStore';
import type { CaptionsWorkerIn, CaptionsWorkerOut, RawWord } from '../workers/captions.worker';
import { mixAudio } from './export/audioMix';
import { projectDuration } from './project';
import type { Project, Word } from './types';

export const CAPTION_LANGS: { id: string; name: string }[] = [
  { id: 'french', name: 'Français' },
  { id: 'english', name: 'Anglais' },
  { id: 'spanish', name: 'Espagnol' },
  { id: 'german', name: 'Allemand' },
  { id: 'italian', name: 'Italien' },
  { id: 'portuguese', name: 'Portugais' },
  { id: 'auto', name: 'Détection auto' },
];

export interface CaptionProgress {
  stage: 'audio' | 'model' | 'transcribe';
  ratio: number;
}

let worker: Worker | null = null;

/** Répartit le texte d'une phrase en mots, au prorata de leur longueur. */
function spread(text: string, start: number, end: number): Word[] {
  const parts = text.split(/\s+/).filter(Boolean);
  const total = parts.reduce((n, w) => n + w.length + 1, 0) || 1;
  let t = start;
  return parts.map((w) => {
    const d = ((w.length + 1) / total) * (end - start);
    const word = { text: w, start: t, end: t + d };
    t += d;
    return word;
  });
}

/**
 * Transcrit le son de la timeline (mix complet, en temps de montage : les sous-titres
 * restent donc calés même après coupes et changements de vitesse).
 */
export async function transcribeProject(project: Project, language: string, onProgress: (p: CaptionProgress) => void, signal: AbortSignal): Promise<Word[]> {
  onProgress({ stage: 'audio', ratio: 0 });
  const resources = useMedia.getState().resources;
  const mix = await mixAudio(project, (id) => resources[id]?.blob, projectDuration(project), { sampleRate: 16000, channels: 1 });
  if (!mix) throw new Error('La timeline ne contient aucun son.');
  const audio = mix.getChannelData(0).slice();

  return new Promise<Word[]>((resolve, reject) => {
    const w = (worker ??= new Worker(new URL('../workers/captions.worker.ts', import.meta.url), { type: 'module' }));
    const stop = () => {
      // Une transcription ne s'interrompt pas proprement : on arrête le worker.
      w.terminate();
      worker = null;
      reject(new DOMException('Annulé', 'AbortError'));
    };
    signal.addEventListener('abort', stop, { once: true });
    const done = () => signal.removeEventListener('abort', stop);
    w.onerror = (e) => {
      done();
      worker = null;
      reject(new Error(e.message || 'Le moteur de transcription n’a pas pu démarrer.'));
    };
    w.onmessage = (ev: MessageEvent<CaptionsWorkerOut>) => {
      const m = ev.data;
      if (m.type === 'progress') onProgress({ stage: m.stage, ratio: m.ratio });
      else if (m.type === 'error') {
        done();
        reject(new Error(m.message));
      } else {
        done();
        resolve(m.wordLevel ? m.words : m.words.flatMap((s: RawWord) => spread(s.text, s.start, s.end)));
      }
    };
    const msg: CaptionsWorkerIn = { audio, language: language === 'auto' ? null : language };
    w.postMessage(msg, [audio.buffer]);
  });
}

/** Regroupe les mots en lignes courtes : N mots max, coupure aux pauses et à la ponctuation forte. */
export function groupWords(words: Word[], maxWords: number): CaptionSegment[] {
  const out: CaptionSegment[] = [];
  let cur: Word[] = [];
  const flush = () => {
    const first = cur[0];
    const last = cur[cur.length - 1];
    if (first && last) out.push({ start: first.start, end: last.end, words: cur });
    cur = [];
  };
  for (const w of words) {
    const prev = cur[cur.length - 1];
    if (prev && (cur.length >= maxWords || w.start - prev.end > 0.6 || /[.!?…]$/.test(prev.text))) flush();
    cur.push(w);
  }
  flush();
  // Chaque ligne reste affichée jusqu'à la suivante (dans la limite de 0,4 s) et ne la chevauche jamais.
  return out.map((s, i) => {
    const next = out[i + 1];
    const end = Math.max(s.end, Math.min(s.end + 0.4, next ? next.start : s.end + 0.4));
    return { ...s, end: next ? Math.min(end, next.start) : end };
  });
}

const stamp = (s: string): number => {
  const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(s);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`) : NaN;
};

/** Lit un fichier de sous-titres .srt ou .vtt. */
export function parseSrt(text: string): CaptionSegment[] {
  const out: CaptionSegment[] = [];
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n').filter((l) => l.trim());
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    const [a, b] = (lines[at] as string).split('-->');
    const start = stamp(a ?? '');
    const end = stamp(b ?? '');
    const content = lines
      .slice(at + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !content) continue;
    out.push({ start, end, words: spread(content, start, end) });
  }
  return out.sort((x, y) => x.start - y.start);
}
