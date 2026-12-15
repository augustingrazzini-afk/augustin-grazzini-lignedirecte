import type { Clip, MediaAsset, Project } from './types';
import type { FrameSources } from './render';
import { clipGain, curveRate } from './anim';
import { clipEnd, isActive, sourceTime, visibleClips } from './project';

type MediaEl = HTMLVideoElement | HTMLAudioElement;
interface Entry {
  el: MediaEl;
  mediaId: string;
  /** Dernier temps demandé à l'arrêt, pour ne pas relancer un seek identique. */
  target: number;
  /** Une première image a été décodée : l'élément reste dessinable pendant un seek. */
  loaded: boolean;
}

interface PoolOptions {
  /** true = aperçu (son joué par les éléments) ; false = export (muet, vidéo seule). */
  audio: boolean;
  onUpdate?: () => void;
}

const once = (el: EventTarget, ok: string[], timeoutMs: number): Promise<void> =>
  new Promise((resolve) => {
    const done = () => {
      ok.forEach((n) => el.removeEventListener(n, done));
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    ok.forEach((n) => el.addEventListener(n, done));
  });

/**
 * Pool d'éléments <video>/<audio> cachés : un par clip (et non par média) pour qu'un même
 * fichier puisse être présent dans deux clips simultanés ou consécutifs. Les éléments sont
 * asservis à l'horloge de lecture : c'est l'horloge qui commande, jamais l'inverse.
 */
export class MediaPool implements FrameSources {
  private entries = new Map<string, Entry>();
  private images = new Map<string, HTMLImageElement>();

  constructor(
    private getUrl: (mediaId: string) => string | undefined,
    private opts: PoolOptions,
  ) {}

  get(clip: Clip, media: MediaAsset): CanvasImageSource | null {
    if (media.kind === 'image') {
      const img = this.images.get(media.id);
      return img && img.complete && img.naturalWidth > 0 ? img : null;
    }
    const e = this.entries.get(clip.id);
    // Pendant un seek, readyState retombe brièvement : on continue de dessiner la dernière
    // image connue plutôt que de faire clignoter l'aperçu en noir.
    return e && e.el instanceof HTMLVideoElement && (e.el.readyState >= 2 || e.loaded) ? e.el : null;
  }

  image(media: MediaAsset): CanvasImageSource | null {
    const img = this.ensureImage(media);
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  private ensureImage(media: MediaAsset): HTMLImageElement | null {
    let img = this.images.get(media.id);
    if (img) return img;
    const url = this.getUrl(media.id);
    if (!url) return null;
    img = new Image();
    img.onload = () => this.opts.onUpdate?.();
    img.src = url;
    this.images.set(media.id, img);
    return img;
  }

  private ensure(clip: Clip, media: MediaAsset): Entry | null {
    const existing = this.entries.get(clip.id);
    if (existing && existing.mediaId === media.id) return existing;
    if (existing) this.drop(clip.id);
    const url = this.getUrl(media.id);
    if (!url) return null;
    const el: MediaEl = media.kind === 'video' ? document.createElement('video') : document.createElement('audio');
    el.preload = 'auto';
    if (el instanceof HTMLVideoElement) el.playsInline = true;
    if (!this.opts.audio) el.muted = true;
    el.src = url;
    const notify = () => this.opts.onUpdate?.();
    el.addEventListener('seeked', notify);
    const entry: Entry = { el, mediaId: media.id, target: -1, loaded: false };
    el.addEventListener('loadeddata', () => {
      entry.loaded = true;
      notify();
    });
    this.entries.set(clip.id, entry);
    return entry;
  }

  private drop(clipId: string): void {
    const e = this.entries.get(clipId);
    if (!e) return;
    e.el.pause();
    e.el.removeAttribute('src');
    e.el.load();
    this.entries.delete(clipId);
  }

  /** Aperçu : cale tous les éléments sur le temps `t` de l'horloge (non bloquant). */
  sync(project: Project, t: number, playing: boolean): void {
    const media = new Map(project.media.map((m) => [m.id, m]));
    const tracks = new Map(project.tracks.map((tr) => [tr.id, tr]));
    const alive = new Set<string>();
    const bg = project.bgMediaId ? media.get(project.bgMediaId) : undefined;
    if (bg) this.ensureImage(bg);
    for (const clip of project.clips) {
      const m = media.get(clip.mediaId);
      const track = tracks.get(clip.trackId);
      if (!m || !track) continue;
      if (m.kind === 'image') {
        this.ensureImage(m);
        continue;
      }
      const active = isActive(clip, t);
      // Fenêtre de préchargement : on prépare les clips qui arrivent pour un enchaînement sans trou
      // (et on garde ceux qui viennent de finir : une transition en a encore besoin).
      const near = t > clip.start - 3 && t < clipEnd(clip) + 1.2;
      if (!near) continue;
      const entry = this.ensure(clip, m);
      if (!entry) continue;
      alive.add(clip.id);
      const { el } = entry;
      // Un clip inversé est rendu par seeks successifs : son son n'est pas joué à l'aperçu.
      el.muted = !this.opts.audio || clip.muted || track.muted || track.hidden || clip.reversed;
      el.volume = Math.max(0, Math.min(1, clipGain(clip, t - clip.start)));
      if (!active) {
        if (!el.paused) el.pause();
        const pre = sourceTime(clip, clip.start > t ? clip.start : clipEnd(clip) - 0.034);
        if (Math.abs(entry.target - pre) > 1e-4) {
          entry.target = pre;
          el.currentTime = pre;
        }
        continue;
      }
      const target = Math.max(0, sourceTime(clip, t));
      if (playing && !clip.reversed) {
        entry.target = -1;
        // Vitesse instantanée = vitesse du clip × courbe de vitesse.
        const rate = Math.max(0.0625, Math.min(16, clip.speed * curveRate(clip.speedCurve, (t - clip.start) / clip.duration)));
        if (Math.abs(el.playbackRate - rate) > 0.01) el.playbackRate = rate;
        if (el.paused) {
          if (Math.abs(el.currentTime - target) > 0.05) el.currentTime = target;
          void el.play().catch(() => undefined);
        } else if (Math.abs(el.currentTime - target) > Math.max(0.3, 0.15 * rate)) {
          el.currentTime = target; // dérive trop forte : on recale sur l'horloge
        }
      } else if (playing) {
        // Lecture inversée : image par image, sans empiler les seeks.
        if (!el.paused) el.pause();
        if (!el.seeking && Math.abs(el.currentTime - target) > 0.02) el.currentTime = target;
        entry.target = -1;
      } else {
        if (!el.paused) el.pause();
        // Sortie de lecture : si l'élément est déjà à moins d'une image du temps voulu, inutile de re-seeker.
        if (entry.target < 0 && Math.abs(el.currentTime - target) < 0.04) entry.target = target;
        if (Math.abs(entry.target - target) > 1e-4) {
          entry.target = target;
          el.currentTime = target;
        }
      }
    }
    for (const id of [...this.entries.keys()]) if (!alive.has(id)) this.drop(id);
  }

  /** Export : positionne exactement chaque vidéo visible et attend que l'image soit décodée. */
  async seekExact(project: Project, t: number): Promise<void> {
    const media = new Map(project.media.map((m) => [m.id, m]));
    const jobs: Promise<void>[] = [];
    const bg = project.bgMediaId ? media.get(project.bgMediaId) : undefined;
    const waitImage = (m: MediaAsset) => {
      const img = this.ensureImage(m);
      if (img && !img.complete) jobs.push(img.decode().catch(() => undefined));
    };
    if (bg) waitImage(bg);
    // Mêmes clips (et mêmes instants figés pendant les transitions) que renderFrame().
    const visible = visibleClips(project, t);
    const needed = new Map(visible.map((v) => [v.clip.id, v.sample]));
    const alive = new Set<string>();
    for (const clip of project.clips) {
      const m = media.get(clip.mediaId);
      if (!m || m.kind === 'audio') continue;
      const sample = needed.get(clip.id);
      if (m.kind === 'image') {
        if (sample !== undefined) waitImage(m);
        continue;
      }
      if (sample === undefined && !(t > clip.start - 1 && t < clipEnd(clip) + 1.2)) continue;
      const entry = this.ensure(clip, m);
      if (!entry) continue;
      alive.add(clip.id);
      if (sample === undefined) continue;
      jobs.push(this.seekEl(entry.el, Math.max(0, Math.min(sourceTime(clip, sample), m.duration - 0.001))));
    }
    for (const id of [...this.entries.keys()]) if (!alive.has(id)) this.drop(id);
    await Promise.all(jobs);
  }

  private async seekEl(el: MediaEl, target: number): Promise<void> {
    if (el.readyState < 1) await once(el, ['loadedmetadata', 'error'], 10000);
    if (!(Math.abs(el.currentTime - target) < 1e-4 && !el.seeking)) {
      const seeked = once(el, ['seeked', 'error'], 4000);
      el.currentTime = target;
      await seeked;
    }
    if (el.readyState < 2) await once(el, ['loadeddata', 'canplay', 'error'], 4000);
  }

  pauseAll(): void {
    for (const e of this.entries.values()) e.el.pause();
  }

  dispose(): void {
    for (const id of [...this.entries.keys()]) this.drop(id);
    this.images.clear();
  }
}
