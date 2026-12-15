import { MediaPool } from './mediaPool';
import { projectDuration } from './project';
import { renderFrame } from './render';
import { setFontListener } from './text';
import { useMedia } from '../store/mediaStore';
import { usePlayback } from '../store/playbackStore';
import { useProject } from '../store/projectStore';

/**
 * Horloge de lecture UNIQUE de l'application.
 * Le temps avance d'après performance.now() ; à chaque image on cale les médias (MediaPool),
 * on dessine via renderFrame(), puis on publie le temps dans le store pour l'UI.
 * À l'arrêt, rien ne tourne : un rendu n'est demandé que si quelque chose change.
 */
class PlaybackEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private pool = new MediaPool((id) => useMedia.getState().resources[id]?.url, {
    audio: true,
    onUpdate: () => this.invalidate(),
  });
  private raf = 0;
  private baseTime = 0;
  private baseNow = 0;
  private suspended = false;

  constructor() {
    useProject.subscribe((s, prev) => {
      if (s.project === prev.project) return;
      if (!s.project) {
        this.pause();
        this.pool.dispose();
        usePlayback.setState({ time: 0 });
        return;
      }
      const dur = projectDuration(s.project);
      if (usePlayback.getState().time > dur) usePlayback.setState({ time: dur });
      this.invalidate();
    });
    useMedia.subscribe(() => this.invalidate());
    setFontListener(() => this.invalidate());
  }

  attach(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
    this.invalidate();
  }

  get duration(): number {
    const p = useProject.getState().project;
    return p ? projectDuration(p) : 0;
  }

  play(): void {
    if (this.suspended || this.duration <= 0) return;
    let t = usePlayback.getState().time;
    if (t >= this.duration - 0.02) t = 0;
    this.baseTime = t;
    this.baseNow = performance.now();
    usePlayback.setState({ time: t, playing: true });
    this.invalidate();
  }

  pause(): void {
    if (!usePlayback.getState().playing) return;
    usePlayback.setState({ playing: false });
    this.pool.pauseAll();
    this.invalidate();
  }

  toggle(): void {
    if (usePlayback.getState().playing) this.pause();
    else this.play();
  }

  seek(t: number): void {
    const time = Math.max(0, Math.min(t, this.duration));
    this.baseTime = time;
    this.baseNow = performance.now();
    usePlayback.setState({ time });
    this.invalidate();
  }

  /** L'export suspend l'aperçu pour ne pas se disputer le décodeur. */
  setSuspended(v: boolean): void {
    this.suspended = v;
    if (v) {
      this.pause();
      this.pool.dispose();
    } else this.invalidate();
  }

  invalidate(): void {
    if (this.raf || this.suspended) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (): void => {
    this.raf = 0;
    const project = useProject.getState().project;
    if (!project || this.suspended) return;
    const dur = projectDuration(project);
    let { time, playing } = usePlayback.getState();
    if (playing) {
      time = this.baseTime + (performance.now() - this.baseNow) / 1000;
      if (time >= dur) {
        time = dur;
        playing = false;
        this.pool.pauseAll();
      }
      usePlayback.setState({ time, playing });
    }
    // À la toute fin, on échantillonne la dernière image plutôt qu'un écran noir.
    const sample = dur > 0 ? Math.min(time, dur - 1e-3) : 0;
    this.pool.sync(project, sample, playing);
    if (this.canvas && this.ctx) renderFrame(this.ctx, project, sample, this.canvas.width, this.canvas.height, this.pool);
    if (playing) this.raf = requestAnimationFrame(this.tick);
  };
}

export const engine = new PlaybackEngine();
