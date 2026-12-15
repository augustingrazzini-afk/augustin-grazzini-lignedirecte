import type { Project } from '../types';
import { clipGain, curveRate } from '../anim';
import { findTrack, sourceSpan } from '../project';

export const EXPORT_SAMPLE_RATE = 48000;

/**
 * Mixe toutes les pistes sonores du projet en un AudioBuffer stéréo 48 kHz.
 * OfflineAudioContext fait le rendu hors temps réel, sur un thread natif.
 */
export async function mixAudio(
  project: Project,
  getBlob: (mediaId: string) => Blob | undefined,
  duration: number,
  format: { sampleRate: number; channels: number } = { sampleRate: EXPORT_SAMPLE_RATE, channels: 2 },
): Promise<AudioBuffer | null> {
  const audible = project.clips.filter((c) => {
    const track = findTrack(project, c.trackId);
    const media = project.media.find((m) => m.id === c.mediaId);
    return !!track && !!media && media.kind !== 'image' && !c.muted && !track.muted && !track.hidden;
  });
  if (!audible.length || duration <= 0) return null;

  const ctx = new OfflineAudioContext(format.channels, Math.ceil(duration * format.sampleRate), format.sampleRate);
  const decoded = new Map<string, AudioBuffer | null>();
  let sources = 0;
  for (const clip of audible) {
    if (!decoded.has(clip.mediaId)) {
      const blob = getBlob(clip.mediaId);
      let buf: AudioBuffer | null = null;
      try {
        if (blob) buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      } catch {
        buf = null; // vidéo sans piste audio : simplement ignorée
      }
      decoded.set(clip.mediaId, buf);
    }
    const buffer = decoded.get(clip.mediaId);
    if (!buffer) continue;
    const src = ctx.createBufferSource();
    const span = sourceSpan(clip);
    if (clip.reversed) {
      // Lecture inversée : on copie la portion utilisée à l'envers.
      const from = Math.floor(clip.trimStart * buffer.sampleRate);
      const len = Math.max(1, Math.min(buffer.length - from, Math.floor(span * buffer.sampleRate)));
      const rev = ctx.createBuffer(buffer.numberOfChannels, len, buffer.sampleRate);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const data = buffer.getChannelData(ch).slice(from, from + len).reverse();
        rev.copyToChannel(data, ch);
      }
      src.buffer = rev;
    } else src.buffer = buffer;
    // Vitesse (avec courbe éventuelle) et volume (images clés + fondus) sous forme d'automations.
    const N = 96;
    const rates = new Float32Array(N);
    const gains = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      rates[i] = Math.max(0.01, clip.speed * curveRate(clip.speedCurve, u));
      gains[i] = clipGain(clip, u * clip.duration);
    }
    const gain = ctx.createGain();
    src.playbackRate.setValueCurveAtTime(rates, clip.start, clip.duration);
    gain.gain.setValueCurveAtTime(gains, clip.start, clip.duration);
    src.connect(gain).connect(ctx.destination);
    src.start(clip.start, clip.reversed ? 0 : clip.trimStart, span);
    src.stop(clip.start + clip.duration);
    sources++;
  }
  return sources ? ctx.startRendering() : null;
}

/** AudioBuffer → WAV PCM 16 bits (entrée audio de FFmpeg). */
export function encodeWav(buf: AudioBuffer): Uint8Array {
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  out.setUint32(4, 36 + n * ch * 2, true);
  str(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true);
  out.setUint32(28, buf.sampleRate * ch * 2, true);
  out.setUint16(32, ch * 2, true);
  out.setUint16(34, 16, true);
  str(36, 'data');
  out.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, (data[c] as Float32Array)[i] as number));
      out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Uint8Array(out.buffer);
}
