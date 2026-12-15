/// <reference lib="webworker" />
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

/**
 * Encodage + multiplexage MP4 hors du thread UI.
 * Le thread principal ne fait que dessiner les images (il a besoin des <video>) et les
 * transfère ici sous forme de VideoFrame ; VideoEncoder/AudioEncoder + mp4-muxer tournent ici.
 */
export type ExportWorkerIn =
  | {
      type: 'init';
      width: number;
      height: number;
      fps: number;
      videoCodec: string;
      bitrate: number;
      audio: { codec: 'aac' | 'opus'; sampleRate: number; channels: number } | null;
    }
  | { type: 'frame'; frame: VideoFrame; key: boolean }
  | { type: 'audio'; channels: Float32Array[]; sampleRate: number }
  | { type: 'finish' };

export type ExportWorkerOut =
  | { type: 'ack'; count: number }
  | { type: 'done'; buffer: ArrayBuffer }
  | { type: 'error'; message: string };

const scope = self as DedicatedWorkerGlobalScope;
const post = (m: ExportWorkerOut, transfer: Transferable[] = []) => scope.postMessage(m, transfer);

let muxer: Muxer<ArrayBufferTarget> | null = null;
let video: VideoEncoder | null = null;
let audioCfg: { codec: 'aac' | 'opus'; sampleRate: number; channels: number } | null = null;
let acked = 0;

async function handle(msg: ExportWorkerIn): Promise<void> {
  switch (msg.type) {
    case 'init': {
      audioCfg = msg.audio;
      muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: { codec: 'avc', width: msg.width, height: msg.height, frameRate: msg.fps },
        audio: msg.audio ? { codec: msg.audio.codec, numberOfChannels: msg.audio.channels, sampleRate: msg.audio.sampleRate } : undefined,
        fastStart: 'in-memory',
        firstTimestampBehavior: 'offset',
      });
      const m = muxer;
      video = new VideoEncoder({
        output: (chunk, meta) => {
          m.addVideoChunk(chunk, meta);
        },
        error: (e) => post({ type: 'error', message: e.message }),
      });
      video.configure({
        codec: msg.videoCodec,
        width: msg.width,
        height: msg.height,
        bitrate: msg.bitrate,
        framerate: msg.fps,
        latencyMode: 'quality',
        avc: { format: 'avc' },
      });
      return;
    }
    case 'frame': {
      if (!video) throw new Error('encodeur non initialisé');
      const enc = video;
      enc.encode(msg.frame, { keyFrame: msg.key });
      msg.frame.close();
      // Contre-pression sur la file d'ENTRÉE de l'encodeur : on n'accuse réception que lorsqu'elle
      // se vide. (Se baser sur les images sorties bloquerait avec un encodeur qui en retient plusieurs.)
      while (enc.encodeQueueSize > 6) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 200);
          enc.addEventListener('dequeue', () => (clearTimeout(timer), resolve()), { once: true });
        });
      }
      post({ type: 'ack', count: ++acked });
      return;
    }
    case 'audio': {
      if (!muxer || !audioCfg) return;
      const m = muxer;
      const enc = new AudioEncoder({
        output: (chunk, meta) => m.addAudioChunk(chunk, meta),
        error: (e) => post({ type: 'error', message: e.message }),
      });
      enc.configure({
        codec: audioCfg.codec === 'aac' ? 'mp4a.40.2' : 'opus',
        sampleRate: msg.sampleRate,
        numberOfChannels: msg.channels.length,
        bitrate: 192_000,
      });
      const total = msg.channels[0]?.length ?? 0;
      const CHUNK = 4800;
      for (let off = 0; off < total; off += CHUNK) {
        const n = Math.min(CHUNK, total - off);
        const planar = new Float32Array(n * msg.channels.length);
        msg.channels.forEach((ch, c) => planar.set(ch.subarray(off, off + n), c * n));
        const data = new AudioData({
          format: 'f32-planar',
          sampleRate: msg.sampleRate,
          numberOfFrames: n,
          numberOfChannels: msg.channels.length,
          timestamp: Math.round((off / msg.sampleRate) * 1e6),
          data: planar,
        });
        enc.encode(data);
        data.close();
      }
      await enc.flush();
      enc.close();
      return;
    }
    case 'finish': {
      if (!video || !muxer) throw new Error('encodeur non initialisé');
      await video.flush();
      video.close();
      muxer.finalize();
      const buffer = muxer.target.buffer;
      post({ type: 'done', buffer }, [buffer]);
      return;
    }
  }
}

// Les messages sont traités strictement dans l'ordre (file de promesses).
let queue: Promise<void> = Promise.resolve();
scope.onmessage = (e: MessageEvent<ExportWorkerIn>) => {
  queue = queue.then(() => handle(e.data)).catch((err: unknown) => post({ type: 'error', message: err instanceof Error ? err.message : String(err) }));
};
