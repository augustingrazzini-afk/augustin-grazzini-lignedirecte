import type { Project } from '../types';
import { MediaPool } from '../mediaPool';
import { renderFrame } from '../render';
import type { ExportWorkerIn, ExportWorkerOut } from '../../workers/export.worker';
import { EXPORT_SAMPLE_RATE } from './audioMix';

export interface EncodeJob {
  project: Project;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  audio: AudioBuffer | null;
  pool: MediaPool;
  signal: AbortSignal;
  /** Débit vidéo imposé (bits/s) ; sinon débit automatique. */
  bitrate?: number;
  onFrame(done: number): void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function videoBitrate(width: number, height: number, fps: number): number {
  // ~0,16 bit par pixel et par image : 1080p30 ≈ 10 Mb/s, 720p30 ≈ 4,5 Mb/s.
  return Math.round(width * height * fps * 0.16);
}

/** Choisit un profil/niveau H.264 que l'encodeur du navigateur accepte, ou null. */
export async function pickH264(width: number, height: number, fps: number): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const load = width * height * fps;
  const level = load <= 1280 * 720 * 30 ? '1f' : load <= 1920 * 1080 * 30 ? '28' : load <= 1920 * 1080 * 60 ? '2a' : '33';
  for (const codec of [`avc1.6400${level}`, `avc1.4d00${level}`, `avc1.4200${level}`, 'avc1.640033', 'avc1.42003e']) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate: videoBitrate(width, height, fps), framerate: fps });
      if (r.supported) return codec;
    } catch {
      /* configuration invalide pour ce navigateur */
    }
  }
  return null;
}

async function pickAudio(): Promise<'aac' | 'opus' | null> {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const [name, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']] as const) {
    try {
      const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: EXPORT_SAMPLE_RATE, numberOfChannels: 2, bitrate: 192_000 });
      if (r.supported) return name;
    } catch {
      /* codec absent */
    }
  }
  return null;
}

/** Export rapide : rendu canvas → VideoFrame → worker (VideoEncoder + mp4-muxer). */
export async function encodeWithWebCodecs(job: EncodeJob, videoCodec: string): Promise<{ blob: Blob; audioCodec: 'aac' | 'opus' | null }> {
  const { project, width, height, fps, totalFrames, pool, signal } = job;
  const audioCodec = job.audio ? await pickAudio() : null;
  console.debug('[export] codec audio', audioCodec);
  const worker = new Worker(new URL('../../workers/export.worker.ts', import.meta.url), { type: 'module' });
  const send = (m: ExportWorkerIn, transfer: Transferable[] = []) => worker.postMessage(m, transfer);

  let acked = 0;
  let failure: Error | null = null;
  let finish: ((b: ArrayBuffer) => void) | null = null;
  const result = new Promise<ArrayBuffer>((resolve) => (finish = resolve));
  worker.onmessage = (e: MessageEvent<ExportWorkerOut>) => {
    if (e.data.type === 'ack') acked = e.data.count;
    else if (e.data.type === 'error') failure = new Error(e.data.message);
    else finish?.(e.data.buffer);
  };
  worker.onerror = (e) => (failure = new Error(e.message || 'erreur du worker d’export'));
  const check = () => {
    if (signal.aborted) throw new DOMException('Export annulé', 'AbortError');
    if (failure) throw failure;
  };

  try {
    send({
      type: 'init',
      width,
      height,
      fps,
      videoCodec,
      bitrate: job.bitrate ?? videoBitrate(width, height, fps),
      audio: job.audio && audioCodec ? { codec: audioCodec, sampleRate: EXPORT_SAMPLE_RATE, channels: 2 } : null,
    });
    if (job.audio && audioCodec) {
      const L = job.audio.getChannelData(0).slice();
      const R = (job.audio.numberOfChannels > 1 ? job.audio.getChannelData(1) : job.audio.getChannelData(0)).slice();
      send({ type: 'audio', channels: [L, R], sampleRate: EXPORT_SAMPLE_RATE }, [L.buffer, R.buffer]);
    }

    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('canvas hors écran indisponible');
    const frameDur = 1e6 / fps;
    for (let i = 0; i < totalFrames; i++) {
      check();
      const t = i / fps;
      await pool.seekExact(project, t);
      renderFrame(ctx, project, t, width, height, pool);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * frameDur), duration: Math.round(frameDur) });
      send({ type: 'frame', frame, key: i % (fps * 2) === 0 }, [frame]);
      // Contre-pression : on n'envoie pas plus d'images que l'encodeur n'en absorbe.
      while (i + 1 - acked > 4) {
        check();
        await sleep(4);
      }
      job.onFrame(i + 1);
    }
    console.debug('[export] images envoyées, finalisation');
    send({ type: 'finish' });
    const buffer = await Promise.race([
      result,
      (async () => {
        for (;;) {
          check();
          await sleep(50);
        }
      })(),
    ]);
    return { blob: new Blob([buffer], { type: 'video/mp4' }), audioCodec };
  } finally {
    worker.terminate();
  }
}
