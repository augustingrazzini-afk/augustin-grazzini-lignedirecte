import type { Project } from '../types';
import { MediaPool } from '../mediaPool';
import { engine } from '../playback';
import { projectDuration, ratioSize } from '../project';
import { useMedia } from '../../store/mediaStore';
import { mixAudio } from './audioMix';
import { encodeWithWebCodecs, pickH264, type EncodeJob } from './webcodecs';

export interface ExportOptions {
  shortSide: 720 | 1080 | 2160;
  fps: 30 | 60;
  /** Débit vidéo en Mb/s ; absent = automatique. */
  bitrateMbps?: number;
}
export type ExportEngine = 'webcodecs' | 'ffmpeg';
export interface ExportProgress {
  phase: 'audio' | 'video' | 'finalize';
  /** 0 → 1 */
  ratio: number;
  etaSec: number | null;
  engine: ExportEngine;
}
export interface ExportResult {
  blob: Blob;
  engine: ExportEngine;
  width: number;
  height: number;
  audioCodec: string | null;
}

/**
 * Pipeline d'export : mixage audio → rendu image par image avec la MÊME renderFrame()
 * que l'aperçu → encodage H.264 (WebCodecs si disponible, sinon FFmpeg.wasm).
 */
export async function exportProject(
  project: Project,
  opts: ExportOptions,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal,
): Promise<ExportResult> {
  const duration = projectDuration(project);
  if (duration <= 0) throw new Error('La timeline est vide.');
  const { width, height } = ratioSize(project.ratio, opts.shortSide);
  const totalFrames = Math.max(1, Math.round(duration * opts.fps));
  const resources = useMedia.getState().resources;
  console.debug('[export] choix du codec');
  const codec = await pickH264(width, height, opts.fps);
  console.debug('[export] codec', codec);
  const which: ExportEngine = codec ? 'webcodecs' : 'ffmpeg';

  // Garde-fou : si l'encodeur du navigateur ne rend plus rien pendant 45 s, on arrête avec un
  // message clair plutôt que de laisser la barre de progression figée indéfiniment.
  const guard = new AbortController();
  const outer = signal;
  outer.addEventListener('abort', () => guard.abort(), { once: true });
  signal = guard.signal;
  let lastBeat = performance.now();
  let stalled = false;
  const report = onProgress;
  onProgress = (p) => {
    lastBeat = performance.now();
    report(p);
  };
  const watchdog = setInterval(() => {
    if (which === 'webcodecs' && performance.now() - lastBeat > 45_000) {
      stalled = true;
      console.debug('[export] aucun progrès depuis 45 s, arrêt');
      guard.abort();
    }
  }, 2000);

  engine.setSuspended(true);
  const pool = new MediaPool((id) => resources[id]?.url, { audio: false });
  try {
    onProgress({ phase: 'audio', ratio: 0, etaSec: null, engine: which });
    const audio = await mixAudio(project, (id) => resources[id]?.blob, duration);
    console.debug('[export] audio mixé');
    if (signal.aborted) throw new DOMException('Export annulé', 'AbortError');

    const started = performance.now();
    const job: EncodeJob = {
      project,
      width,
      height,
      fps: opts.fps,
      totalFrames,
      audio,
      pool,
      signal,
      bitrate: opts.bitrateMbps ? opts.bitrateMbps * 1e6 : undefined,
      onFrame(done) {
        const elapsed = (performance.now() - started) / 1000;
        const eta = done >= 5 ? (elapsed / done) * (totalFrames - done) : null;
        onProgress({ phase: 'video', ratio: 0.03 + 0.94 * (done / totalFrames), etaSec: eta, engine: which });
      },
    };

    if (codec) {
      const r = await encodeWithWebCodecs(job, codec);
      onProgress({ phase: 'finalize', ratio: 1, etaSec: 0, engine: which });
      return { blob: r.blob, engine: which, width, height, audioCodec: r.audioCodec };
    }
    // Import dynamique : le cœur FFmpeg (~30 Mo) n'est chargé que s'il est réellement nécessaire.
    const { encodeWithFfmpeg } = await import('./ffmpeg');
    const blob = await encodeWithFfmpeg(job);
    onProgress({ phase: 'finalize', ratio: 1, etaSec: 0, engine: which });
    return { blob, engine: which, width, height, audioCodec: audio ? 'aac' : null };
  } catch (e) {
    if (stalled && !outer.aborted) throw new Error('l’encodage s’est bloqué. Relancez l’export ; si le problème persiste, baissez la résolution.');
    throw e;
  } finally {
    clearInterval(watchdog);
    pool.dispose();
    engine.setSuspended(false);
  }
}
