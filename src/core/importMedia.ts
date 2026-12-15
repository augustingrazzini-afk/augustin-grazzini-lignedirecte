import type { MediaAsset, MediaKind, Project, ThumbStrip } from './types';
import { uid } from './project';
import { StorageFullError, loadMediaBlob, loadPeaks, loadThumb, saveMediaBlob, savePeaks, saveThumb } from './storage';
import { useMedia } from '../store/mediaStore';
import { useProject } from '../store/projectStore';
import { toast } from '../store/toastStore';
import type { WaveformRequest, WaveformResponse } from '../workers/waveform.worker';

const THUMB_H = 56;
const MAX_THUMBS = 30;

const EXT: Record<string, MediaKind> = {
  mp4: 'video', mov: 'video', webm: 'video', m4v: 'video', mkv: 'video',
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', avif: 'image',
  mp3: 'audio', wav: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio', flac: 'audio', opus: 'audio',
};

function kindOf(file: File): MediaKind | null {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('audio/')) return 'audio';
  return EXT[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}

const waitEvent = (el: EventTarget, ok: string, ms = 15000): Promise<void> =>
  new Promise((resolve, reject) => {
    const cleanup = () => {
      el.removeEventListener(ok, onOk);
      el.removeEventListener('error', onErr);
      clearTimeout(timer);
    };
    const onOk = () => (cleanup(), resolve());
    const onErr = () => (cleanup(), reject(new Error('décodage impossible')));
    const timer = setTimeout(onErr, ms);
    el.addEventListener(ok, onOk);
    el.addEventListener('error', onErr);
  });

const toJpeg = (c: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('miniature impossible'))), 'image/jpeg', 0.7));

let audioCtx: AudioContext | null = null;
export const getAudioContext = (): AudioContext => (audioCtx ??= new AudioContext());

interface Probe {
  duration: number;
  width: number;
  height: number;
  thumbs?: ThumbStrip;
  thumbBlob?: Blob;
  peaks?: Float32Array;
  peaksPerSec?: number;
}

/**
 * Vidéo : métadonnées + bande de miniatures. Le décodage passe obligatoirement par un
 * <video> (thread principal), mais chaque étape est asynchrone : l'UI ne gèle pas.
 */
async function probeVideo(url: string): Promise<Probe> {
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  v.playsInline = true;
  v.src = url;
  try {
    await waitEvent(v, 'loadeddata');
    let duration = v.duration;
    if (!Number.isFinite(duration)) {
      // Certains WebM (enregistrés en direct) n'annoncent pas leur durée : un seek lointain la révèle.
      v.currentTime = 1e7;
      await waitEvent(v, 'seeked');
      duration = Number.isFinite(v.duration) ? v.duration : v.currentTime;
    }
    if (!v.videoWidth || !v.videoHeight || !(duration > 0)) throw new Error('piste vidéo illisible');
    const tileW = Math.max(16, Math.round((THUMB_H * v.videoWidth) / v.videoHeight));
    const count = Math.max(1, Math.min(MAX_THUMBS, Math.ceil(duration)));
    const interval = duration / count;
    const canvas = document.createElement('canvas');
    canvas.width = tileW * count;
    canvas.height = THUMB_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas indisponible');
    for (let i = 0; i < count; i++) {
      v.currentTime = Math.min(duration - 0.05, (i + 0.5) * interval);
      await waitEvent(v, 'seeked', 8000);
      ctx.drawImage(v, i * tileW, 0, tileW, THUMB_H);
    }
    return {
      duration,
      width: v.videoWidth,
      height: v.videoHeight,
      thumbs: { count, interval, tileW, tileH: THUMB_H },
      thumbBlob: await toJpeg(canvas),
    };
  } finally {
    v.removeAttribute('src');
    v.load();
  }
}

async function probeImage(url: string): Promise<Probe> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const tileW = Math.max(16, Math.round((THUMB_H * img.naturalWidth) / img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = tileW;
  canvas.height = THUMB_H;
  canvas.getContext('2d')?.drawImage(img, 0, 0, tileW, THUMB_H);
  return {
    duration: 0,
    width: img.naturalWidth,
    height: img.naturalHeight,
    thumbs: { count: 1, interval: 1, tileW, tileH: THUMB_H },
    thumbBlob: await toJpeg(canvas),
  };
}

export function computePeaks(samples: Float32Array, sampleRate: number, peaksPerSec: number): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/waveform.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<WaveformResponse>) => {
      resolve(e.data.peaks);
      worker.terminate();
    };
    worker.onerror = () => {
      reject(new Error('forme d’onde impossible'));
      worker.terminate();
    };
    const req: WaveformRequest = { samples, sampleRate, peaksPerSec };
    worker.postMessage(req, [samples.buffer]);
  });
}

async function probeAudio(file: Blob): Promise<Probe> {
  const buf = await getAudioContext().decodeAudioData(await file.arrayBuffer());
  const peaksPerSec = Math.max(1, Math.min(50, Math.floor(20000 / Math.max(1, buf.duration))));
  const peaks = await computePeaks(buf.getChannelData(0).slice(), buf.sampleRate, peaksPerSec);
  return { duration: buf.duration, width: 0, height: 0, peaks, peaksPerSec };
}

/** Importe des fichiers dans le projet courant : analyse, miniatures, stockage IndexedDB. */
export async function importFiles(files: File[], silent = false): Promise<MediaAsset[]> {
  const added: MediaAsset[] = [];
  const store = useMedia;
  for (const file of files) {
    const kind = kindOf(file);
    if (!kind) {
      toast.error(`Format non supporté : ${file.name}`);
      continue;
    }
    store.setState({ importing: store.getState().importing + 1 });
    const url = URL.createObjectURL(file);
    try {
      const probe = kind === 'video' ? await probeVideo(url) : kind === 'image' ? await probeImage(url) : await probeAudio(file);
      const asset: MediaAsset = {
        id: uid(),
        name: file.name,
        kind,
        mime: file.type,
        size: file.size,
        duration: probe.duration,
        width: probe.width,
        height: probe.height,
        thumbs: probe.thumbs,
        peaksPerSec: probe.peaksPerSec,
      };
      await saveMediaBlob(asset.id, file);
      if (probe.thumbBlob) await saveThumb(asset.id, probe.thumbBlob);
      if (probe.peaks) await savePeaks(asset.id, probe.peaks);
      store.getState().put(asset.id, {
        blob: file,
        url,
        thumbUrl: probe.thumbBlob ? URL.createObjectURL(probe.thumbBlob) : undefined,
        peaks: probe.peaks,
      });
      // L'ajout à la bibliothèque n'entre pas dans l'historique (un undo ne « désimporte » pas).
      useProject.getState().update((p) => ({ ...p, media: [...p.media, asset] }), { history: false });
      added.push(asset);
    } catch (e) {
      URL.revokeObjectURL(url);
      if (e instanceof StorageFullError) toast.error(`${file.name} : ${e.message}`);
      else if (e instanceof RangeError) toast.error(`Mémoire insuffisante pour importer ${file.name}`);
      else toast.error(`Format non supporté ou fichier illisible : ${file.name}`);
    } finally {
      store.setState({ importing: store.getState().importing - 1 });
    }
  }
  if (added.length && !silent) toast.success(added.length > 1 ? `${added.length} médias importés` : `${added[0]?.name} importé`);
  return added;
}

/** À l'ouverture d'un projet : recharge les fichiers depuis IndexedDB. */
export async function loadProjectMedia(project: Project): Promise<void> {
  const store = useMedia.getState();
  store.clear();
  let missing = 0;
  await Promise.all(
    project.media.map(async (m) => {
      const [blob, thumb, peaks] = await Promise.all([loadMediaBlob(m.id), loadThumb(m.id), loadPeaks(m.id)]);
      if (!blob) {
        missing++;
        return;
      }
      useMedia.getState().put(m.id, {
        blob,
        url: URL.createObjectURL(blob),
        thumbUrl: thumb ? URL.createObjectURL(thumb) : undefined,
        peaks,
      });
    }),
  );
  if (missing) toast.error(`${missing} média(s) introuvable(s) dans le stockage du navigateur`);
}
