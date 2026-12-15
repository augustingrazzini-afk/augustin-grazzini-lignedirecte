import { FFmpeg } from '@ffmpeg/ffmpeg';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import { renderFrame } from '../render';
import { encodeWav } from './audioMix';
import type { EncodeJob } from './webcodecs';

/** Nombre d'images par segment : borne la mémoire du système de fichiers virtuel de FFmpeg. */
const SEGMENT = 90;

/**
 * Export de secours (navigateurs sans encodeur H.264 WebCodecs) : FFmpeg.wasm + libx264.
 * FFmpeg tourne dans son propre worker. Les images sont encodées par segments puis
 * concaténées sans réencodage, pour ne jamais garder toute la vidéo en JPEG en mémoire.
 */
export async function encodeWithFfmpeg(job: EncodeJob): Promise<Blob> {
  const { project, width, height, fps, totalFrames, pool, signal } = job;
  const ffmpeg = new FFmpeg();
  const abort = () => ffmpeg.terminate();
  signal.addEventListener('abort', abort);
  const check = () => {
    if (signal.aborted) throw new DOMException('Export annulé', 'AbortError');
  };
  const run = async (args: string[]) => {
    const code = await ffmpeg.exec(args);
    check();
    if (code !== 0) throw new Error(`FFmpeg a échoué (code ${code})`);
  };

  try {
    await ffmpeg.load({ coreURL, wasmURL });
    check();
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('canvas hors écran indisponible');

    const segments: string[] = [];
    let inSegment = 0;
    const flush = async () => {
      if (!inSegment) return;
      const name = `seg${segments.length}.mp4`;
      await run([
        '-framerate', String(fps), '-i', 'f%05d.jpg', '-frames:v', String(inSegment),
        '-c:v', 'libx264', '-preset', 'ultrafast', ...(job.bitrate ? ['-b:v', String(Math.round(job.bitrate))] : ['-crf', '16']), '-pix_fmt', 'yuv420p', '-r', String(fps), name,
      ]);
      for (let k = 0; k < inSegment; k++) await ffmpeg.deleteFile(`f${String(k).padStart(5, '0')}.jpg`);
      segments.push(name);
      inSegment = 0;
    };

    for (let i = 0; i < totalFrames; i++) {
      check();
      const t = i / fps;
      await pool.seekExact(project, t);
      renderFrame(ctx, project, t, width, height, pool);
      const jpg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
      await ffmpeg.writeFile(`f${String(inSegment).padStart(5, '0')}.jpg`, new Uint8Array(await jpg.arrayBuffer()));
      inSegment++;
      if (inSegment === SEGMENT) await flush();
      job.onFrame(i + 1);
    }
    await flush();

    await ffmpeg.writeFile('list.txt', new TextEncoder().encode(segments.map((s) => `file '${s}'`).join('\n')));
    const audioArgs: string[] = [];
    if (job.audio) {
      await ffmpeg.writeFile('audio.wav', encodeWav(job.audio));
      audioArgs.push('-i', 'audio.wav', '-c:a', 'aac', '-b:a', '192k');
    }
    await run(['-f', 'concat', '-safe', '0', '-i', 'list.txt', ...audioArgs, '-c:v', 'copy', '-movflags', '+faststart', 'out.mp4']);
    const data = await ffmpeg.readFile('out.mp4');
    if (typeof data === 'string') throw new Error('sortie FFmpeg invalide');
    return new Blob([new Uint8Array(data)], { type: 'video/mp4' });
  } finally {
    signal.removeEventListener('abort', abort);
    ffmpeg.terminate();
  }
}
