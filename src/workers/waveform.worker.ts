/// <reference lib="webworker" />
/** Calcule les pics (amplitude max par tranche) d'un canal audio, hors du thread UI. */
export interface WaveformRequest {
  samples: Float32Array;
  sampleRate: number;
  peaksPerSec: number;
}
export interface WaveformResponse {
  peaks: Float32Array;
}

self.onmessage = (e: MessageEvent<WaveformRequest>) => {
  const { samples, sampleRate, peaksPerSec } = e.data;
  const step = Math.max(1, Math.floor(sampleRate / peaksPerSec));
  const count = Math.ceil(samples.length / step);
  const peaks = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let max = 0;
    const end = Math.min(samples.length, (i + 1) * step);
    for (let j = i * step; j < end; j++) {
      const v = Math.abs(samples[j] as number);
      if (v > max) max = v;
    }
    peaks[i] = max;
  }
  const res: WaveformResponse = { peaks };
  (self as DedicatedWorkerGlobalScope).postMessage(res, [peaks.buffer]);
};
