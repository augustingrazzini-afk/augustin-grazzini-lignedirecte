/// <reference lib="webworker" />
import { env, pipeline } from '@huggingface/transformers';

/**
 * Transcription Whisper dans un Web Worker (transformers.js). Le modèle est téléchargé une
 * seule fois depuis Hugging Face puis gardé en cache par le navigateur ; l'audio ne quitte
 * jamais la machine.
 */
export type CaptionsWorkerIn = { audio: Float32Array; language: string | null };
export interface RawWord {
  text: string;
  start: number;
  end: number;
}
export type CaptionsWorkerOut =
  | { type: 'progress'; stage: 'model' | 'transcribe'; ratio: number }
  | { type: 'done'; words: RawWord[]; wordLevel: boolean }
  | { type: 'error'; message: string };

interface Chunk {
  text: string;
  timestamp: [number, number | null];
}
type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string; chunks?: Chunk[] }>;
// Le type générique de pipeline() est trop complexe pour TypeScript : on le restreint à notre usage.
const load = pipeline as unknown as (task: string, model: string, opts: Record<string, unknown>) => Promise<Asr>;

const MODEL = 'onnx-community/whisper-base_timestamped';
const post = (m: CaptionsWorkerOut) => (self as DedicatedWorkerGlobalScope).postMessage(m);

// Moteur ONNX servi par l'application (copié dans public/ort), pas par un CDN.
const wasm = env.backends.onnx.wasm;
if (wasm) {
  const base = new URL(`${import.meta.env.BASE_URL}ort/`, self.location.origin).href;
  wasm.wasmPaths = { mjs: `${base}ort-wasm-simd-threaded.asyncify.mjs`, wasm: `${base}ort-wasm-simd-threaded.asyncify.wasm` };
}

let asr: Promise<Asr> | null = null;
function getAsr(): Promise<Asr> {
  if (asr) return asr;
  // Progression du téléchargement, cumulée sur tous les fichiers du modèle.
  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: { status?: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== 'progress' || !p.file || !p.total) return;
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
    let loaded = 0;
    let total = 0;
    for (const f of files.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    post({ type: 'progress', stage: 'model', ratio: total ? loaded / total : 0 });
  };
  const gpu = 'gpu' in navigator;
  const make = (device: 'webgpu' | 'wasm') =>
    load('automatic-speech-recognition', MODEL, {
      device,
      dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
      progress_callback,
    });
  // WebGPU si disponible (bien plus rapide), sinon WebAssembly.
  asr = (gpu ? make('webgpu').catch(() => make('wasm')) : make('wasm')).catch((e: unknown) => {
    asr = null;
    throw e;
  });
  return asr;
}

self.onmessage = async (ev: MessageEvent<CaptionsWorkerIn>) => {
  const { audio, language } = ev.data;
  try {
    const model = await getAsr();
    post({ type: 'progress', stage: 'transcribe', ratio: 0 });
    const base = { chunk_length_s: 30, stride_length_s: 5, task: 'transcribe', ...(language ? { language } : {}) };
    let chunks: Chunk[] = [];
    let wordLevel = true;
    try {
      chunks = (await model(audio, { ...base, return_timestamps: 'word' })).chunks ?? [];
    } catch {
      // Repli : horodatage par phrase, les mots sont ensuite répartis dans chaque phrase.
      wordLevel = false;
      chunks = (await model(audio, { ...base, return_timestamps: true })).chunks ?? [];
    }
    const total = audio.length / 16000;
    const words: RawWord[] = chunks
      .map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: c.timestamp[1] ?? Math.min(total, c.timestamp[0] + 2) }))
      .filter((w) => w.text.length > 0 && Number.isFinite(w.start));
    post({ type: 'done', words, wordLevel });
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
