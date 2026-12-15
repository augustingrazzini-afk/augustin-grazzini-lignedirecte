import { FFmpeg } from '@ffmpeg/ffmpeg';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import { useMedia } from '../../store/mediaStore';
import { MediaPool } from '../mediaPool';
import { engine } from '../playback';
import { projectDuration, ratioSize } from '../project';
import { renderFrame } from '../render';
import type { Project } from '../types';
import { encodeWav, mixAudio } from './audioMix';

/** Exports annexes : image fixe, son seul (WAV / MP3) et GIF animé. */

const aborted = () => new DOMException('Export annulé', 'AbortError');
const blobOf = (data: Uint8Array | string, type: string): Blob => {
  if (typeof data === 'string') throw new Error('sortie FFmpeg invalide');
  return new Blob([new Uint8Array(data)], { type });
};

async function withPool<T>(fn: (pool: MediaPool) => Promise<T>): Promise<T> {
  const resources = useMedia.getState().resources;
  engine.setSuspended(true);
  const pool = new MediaPool((id) => resources[id]?.url, { audio: false });
  try {
    return await fn(pool);
  } finally {
    pool.dispose();
    engine.setSuspended(false);
  }
}

/** Image PNG du montage à l'instant donné. */
export function exportStill(project: Project, time: number, shortSide: number): Promise<Blob> {
  const { width, height } = ratioSize(project.ratio, shortSide);
  return withPool(async (pool) => {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('canvas hors écran indisponible');
    await pool.seekExact(project, time);
    renderFrame(ctx, project, time, width, height, pool);
    return canvas.convertToBlob({ type: 'image/png' });
  });
}

/** Son du montage seul. Le WAV est produit directement, le MP3 passe par FFmpeg (libmp3lame). */
export async function exportAudio(project: Project, format: 'wav' | 'mp3', signal: AbortSignal): Promise<Blob> {
  const resources = useMedia.getState().resources;
  const mix = await mixAudio(project, (id) => resources[id]?.blob, projectDuration(project));
  if (!mix) throw new Error('La timeline ne contient aucun son.');
  const wav = encodeWav(mix);
  if (format === 'wav') return new Blob([new Uint8Array(wav)], { type: 'audio/wav' });
  const ffmpeg = new FFmpeg();
  const stop = () => ffmpeg.terminate();
  signal.addEventListener('abort', stop);
  try {
    await ffmpeg.load({ coreURL, wasmURL });
    await ffmpeg.writeFile('a.wav', wav);
    const code = await ffmpeg.exec(['-i', 'a.wav', '-c:a', 'libmp3lame', '-b:a', '192k', 'out.mp3']);
    if (signal.aborted) throw aborted();
    if (code !== 0) throw new Error(`FFmpeg a échoué (code ${code})`);
    return blobOf(await ffmpeg.readFile('out.mp3'), 'audio/mpeg');
  } finally {
    signal.removeEventListener('abort', stop);
    ffmpeg.terminate();
  }
}

export const GIF_MAX_SECONDS = 20;

/** GIF animé (palette optimisée par FFmpeg). Limité à 20 s : au-delà le fichier devient énorme. */
export async function exportGif(project: Project, opts: { shortSide: number; fps: number }, onProgress: (ratio: number) => void, signal: AbortSignal): Promise<Blob> {
  const duration = Math.min(GIF_MAX_SECONDS, projectDuration(project));
  if (duration <= 0) throw new Error('La timeline est vide.');
  const { width, height } = ratioSize(project.ratio, opts.shortSide);
  const total = Math.max(1, Math.round(duration * opts.fps));
  const ffmpeg = new FFmpeg();
  const stop = () => ffmpeg.terminate();
  signal.addEventListener('abort', stop);
  try {
    await ffmpeg.load({ coreURL, wasmURL });
    await withPool(async (pool) => {
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('canvas hors écran indisponible');
      for (let i = 0; i < total; i++) {
        if (signal.aborted) throw aborted();
        const t = i / opts.fps;
        await pool.seekExact(project, t);
        renderFrame(ctx, project, t, width, height, pool);
        const jpg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
        await ffmpeg.writeFile(`g${String(i).padStart(5, '0')}.jpg`, new Uint8Array(await jpg.arrayBuffer()));
        onProgress((0.85 * (i + 1)) / total);
      }
    });
    const code = await ffmpeg.exec(['-framerate', String(opts.fps), '-i', 'g%05d.jpg', '-vf', 'split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', '-loop', '0', 'out.gif']);
    if (signal.aborted) throw aborted();
    if (code !== 0) throw new Error(`FFmpeg a échoué (code ${code})`);
    onProgress(1);
    return blobOf(await ffmpeg.readFile('out.gif'), 'image/gif');
  } finally {
    signal.removeEventListener('abort', stop);
    ffmpeg.terminate();
  }
}
