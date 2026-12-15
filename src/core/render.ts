import { animMods, ease, hash, kfValue } from './anim';
import { FILTERS, neutralAdjust } from './catalog';
import { visibleClips, type VisibleClip } from './project';
import { drawText, layoutText, type TextLayout } from './text';
import type { Adjust, Clip, MediaAsset, Project } from './types';

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Fournit l'image courante d'un clip (élément <video> calé au bon temps, ou image). */
export interface FrameSources {
  get(clip: Clip, media: MediaAsset): CanvasImageSource | null;
  image(media: MediaAsset): CanvasImageSource | null;
}

/* ---------- Calques de travail (un jeu par taille de sortie) ---------- */
interface Scratch {
  a: CanvasRenderingContext2D;
  b: CanvasRenderingContext2D;
  c: CanvasRenderingContext2D;
}
const scratch = new Map<string, Scratch>();
function layers(W: number, H: number): Scratch {
  const key = `${W}x${H}`;
  let s = scratch.get(key);
  if (!s) {
    const make = (read = false) => {
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = H;
      return cv.getContext('2d', { willReadFrequently: read }) as CanvasRenderingContext2D;
    };
    s = { a: make(), b: make(), c: make() };
    if (scratch.size > 3) scratch.clear();
    scratch.set(key, s);
  }
  return s;
}
const wipe = (c: CanvasRenderingContext2D, W: number, H: number) => {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.filter = 'none';
  c.clearRect(0, 0, W, H);
};

/* ---------- Réglages d'image ---------- */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Réglages effectifs = réglages manuels + filtre prédéfini × intensité. */
export function effectiveAdjust(clip: Clip): { adj: Adjust; extra: string } {
  const adj = { ...neutralAdjust(), ...clip.adjust };
  let extra = '';
  const f = clip.filter ? FILTERS.find((x) => x.id === clip.filter) : undefined;
  if (f) {
    const k = clip.filterAmount ?? 1;
    for (const key of Object.keys(f.adjust) as (keyof Adjust)[]) adj[key] = clamp(adj[key] + (f.adjust[key] ?? 0) * k, -1, 1);
    if (f.sepia) extra += ` sepia(${f.sepia * k})`;
    if (f.grayscale) extra += ` grayscale(${f.grayscale * k})`;
    if (f.hue) extra += ` hue-rotate(${f.hue * k}deg)`;
  }
  return { adj, extra };
}

/** Netteté : filtres SVG de convolution injectés une fois dans le document. */
let sharpenReady = false;
function sharpenUrl(amount: number): string {
  const level = Math.round(clamp(amount, 0, 1) * 5);
  if (!level) return '';
  if (!sharpenReady) {
    sharpenReady = true;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    for (let l = 1; l <= 5; l++) {
      const k = l * 0.22;
      const filter = document.createElementNS(ns, 'filter');
      filter.id = `reelo-sharpen-${l}`;
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      const fe = document.createElementNS(ns, 'feConvolveMatrix');
      fe.setAttribute('order', '3');
      fe.setAttribute('preserveAlpha', 'true');
      fe.setAttribute('kernelMatrix', `0 ${-k} 0 ${-k} ${1 + 4 * k} ${-k} 0 ${-k} 0`);
      filter.appendChild(fe);
      svg.appendChild(filter);
    }
    document.body.appendChild(svg);
  }
  return ` url(#reelo-sharpen-${level})`;
}

function cssFilter(adj: Adjust, extra: string): string {
  let f = '';
  const bright = (1 + adj.brightness * 0.5) * Math.pow(2, adj.exposure * 0.8);
  if (Math.abs(bright - 1) > 1e-3) f += ` brightness(${bright.toFixed(3)})`;
  if (adj.contrast) f += ` contrast(${(1 + adj.contrast * 0.6).toFixed(3)})`;
  if (adj.saturation) f += ` saturate(${(1 + adj.saturation).toFixed(3)})`;
  return (f + extra + sharpenUrl(adj.sharpness)).trim();
}

/** Température, teinte et vignette : voiles colorés peints uniquement sur les pixels du clip. */
function paintOverlays(L: CanvasRenderingContext2D, adj: Adjust, w: number, h: number): void {
  L.globalCompositeOperation = 'source-atop';
  const veil = (color: string, a: number) => {
    if (a <= 0.004) return;
    L.globalAlpha = a;
    L.fillStyle = color;
    L.fillRect(-w / 2, -h / 2, w, h);
  };
  veil(adj.temperature > 0 ? '#ff8a00' : '#0a7bff', Math.abs(adj.temperature) * 0.28);
  veil(adj.tint > 0 ? '#ff2bd6' : '#19d44b', Math.abs(adj.tint) * 0.22);
  if (adj.vignette > 0.004) {
    const r = Math.hypot(w, h) / 2;
    const g = L.createRadialGradient(0, 0, r * (0.75 - adj.vignette * 0.45), 0, 0, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${0.35 + adj.vignette * 0.6})`);
    L.globalAlpha = 1;
    L.fillStyle = g;
    L.fillRect(-w / 2, -h / 2, w, h);
  }
  L.globalAlpha = 1;
  L.globalCompositeOperation = 'source-over';
}

/** Masque : ne conserve que la forme (ou son inverse), avec un contour progressif. */
function paintMask(L: CanvasRenderingContext2D, clip: Clip, w: number, h: number): void {
  const m = clip.mask;
  if (!m) return;
  L.globalCompositeOperation = m.invert ? 'destination-out' : 'destination-in';
  const soft = clamp(m.feather, 0, 1);
  const big = Math.hypot(w, h);
  let g: CanvasGradient;
  if (m.type === 'circle') {
    const r = Math.max(1, (Math.min(w, h) / 2) * m.size);
    g = L.createRadialGradient(0, 0, r * (1 - soft * 0.9), 0, 0, r);
    g.addColorStop(0, '#000');
    g.addColorStop(1, 'rgba(0,0,0,0)');
  } else if (m.type === 'rect') {
    // Rectangle : un flou sur la forme donne le contour progressif.
    L.filter = soft > 0.01 ? `blur(${(soft * Math.min(w, h) * 0.12).toFixed(1)}px)` : 'none';
    L.fillStyle = '#000';
    L.fillRect((-w * m.size) / 2, (-h * m.size) / 2, w * m.size, h * m.size);
    L.filter = 'none';
    L.globalCompositeOperation = 'source-over';
    return;
  } else if (m.type === 'line') {
    // Ligne : garde la partie haute ; `size` déplace la ligne de coupe.
    const y = (m.size - 0.5) * h;
    const band = Math.max(1, soft * h * 0.4);
    g = L.createLinearGradient(0, y - band / 2, 0, y + band / 2);
    g.addColorStop(0, '#000');
    g.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    // Miroir : bande horizontale centrée.
    const half = (h * m.size) / 2;
    const band = Math.max(1, soft * half);
    g = L.createLinearGradient(0, -half, 0, half);
    const e = clamp(band / (2 * half), 0.001, 0.5);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(e, '#000');
    g.addColorStop(1 - e, '#000');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    L.fillStyle = g;
    L.fillRect(-big, -half, big * 2, half * 2);
    // Tout ce qui dépasse de la bande est supprimé.
    L.globalCompositeOperation = m.invert ? 'source-over' : 'destination-out';
    if (!m.invert) {
      L.fillStyle = '#000';
      L.fillRect(-big, -big, big * 2, big - half);
      L.fillRect(-big, half, big * 2, big - half);
    }
    L.globalCompositeOperation = 'source-over';
    return;
  }
  L.fillStyle = g;
  L.fillRect(-big, -big, big * 2, big * 2);
  L.globalCompositeOperation = 'source-over';
}

/** Incrustation fond vert : rend transparents les pixels proches de la couleur clé. */
function chromaKey(L: CanvasRenderingContext2D, clip: Clip, W: number, H: number): void {
  const ck = clip.chroma;
  if (!ck) return;
  const n = parseInt(ck.color.slice(1), 16);
  const kr = (n >> 16) & 255;
  const kg = (n >> 8) & 255;
  const kb = n & 255;
  // Distance dans le plan de chrominance (Cb, Cr) : insensible aux variations d'éclairage.
  const kcb = -0.169 * kr - 0.331 * kg + 0.5 * kb;
  const kcr = 0.5 * kr - 0.419 * kg - 0.081 * kb;
  const inner = 20 + ck.tolerance * 120;
  const outer = inner + 4 + ck.softness * 80;
  const img = L.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i] as number;
    const g = d[i + 1] as number;
    const b = d[i + 2] as number;
    const cb = -0.169 * r - 0.331 * g + 0.5 * b - kcb;
    const cr = 0.5 * r - 0.419 * g - 0.081 * b - kcr;
    const dist = Math.sqrt(cb * cb + cr * cr);
    if (dist < inner) d[i + 3] = 0;
    else if (dist < outer) {
      d[i + 3] = ((d[i + 3] as number) * (dist - inner)) / (outer - inner);
      // Retire le reflet vert résiduel sur les bords.
      if (g > r && g > b) d[i + 1] = (r + b) / 2;
    }
  }
  L.putImageData(img, 0, 0);
}

/* ---------- Effets (post-traitement du calque) ---------- */

function rgbSplit(s: Scratch, W: number, H: number, dx: number): void {
  const { a, b, c } = s;
  wipe(b, W, H);
  const channels: [string, number][] = [['#ff0000', -dx], ['#00ff00', 0], ['#0000ff', dx]];
  for (const [color, off] of channels) {
    wipe(c, W, H);
    c.drawImage(a.canvas, 0, 0);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = color;
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(a.canvas, 0, 0);
    b.globalCompositeOperation = 'lighter';
    b.drawImage(c.canvas, off, 0);
  }
  wipe(a, W, H);
  a.drawImage(b.canvas, 0, 0);
}

function slices(s: Scratch, W: number, H: number, time: number, amount: number): void {
  const { a, b } = s;
  wipe(b, W, H);
  b.drawImage(a.canvas, 0, 0);
  const seed = Math.floor(time * 14);
  const count = 3 + Math.floor(hash(seed) * 5);
  for (let i = 0; i < count; i++) {
    const y = Math.floor(hash(seed + i * 7.3) * H);
    const h = Math.max(2, Math.floor(hash(seed + i * 3.1) * H * 0.09));
    const dx = (hash(seed + i * 11.7) - 0.5) * W * 0.22 * amount;
    a.clearRect(0, y, W, h);
    a.drawImage(b.canvas, 0, y, W, h, dx, y, W, h);
  }
}

function motionBlur(s: Scratch, W: number, H: number, amount: number): void {
  const { a, b } = s;
  wipe(b, W, H);
  b.drawImage(a.canvas, 0, 0);
  wipe(a, W, H);
  const taps = 9;
  a.globalCompositeOperation = 'lighter';
  a.globalAlpha = 1 / taps;
  for (let i = 0; i < taps; i++) a.drawImage(b.canvas, (i - (taps - 1) / 2) * W * 0.012 * amount, 0);
  a.globalAlpha = 1;
  a.globalCompositeOperation = 'source-over';
}

function scanlines(L: CanvasRenderingContext2D, W: number, H: number, time: number, amount: number): void {
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.globalCompositeOperation = 'source-atop';
  L.fillStyle = `rgba(0,0,0,${0.22 * amount})`;
  const step = Math.max(2, Math.round(H / 240));
  for (let y = 0; y < H; y += step * 2) L.fillRect(0, y, W, step);
  // Bande de bruit qui défile.
  const y = ((time * 0.35) % 1) * H;
  L.fillStyle = `rgba(255,255,255,${0.1 * amount})`;
  L.fillRect(0, y, W, H * 0.05);
  L.globalCompositeOperation = 'source-over';
}

function postEffects(s: Scratch, clip: Clip, W: number, H: number, time: number): void {
  for (const e of clip.effects) {
    const amount = e.params.amount ?? 0.6;
    if (e.type === 'rgbsplit') rgbSplit(s, W, H, W * 0.012 * amount * (1 + 0.4 * Math.sin(time * 9)));
    else if (e.type === 'glitch') {
      // Rafales : l'effet ne se déclenche que par moments.
      const burst = hash(Math.floor(time * 5)) > 0.45 ? 1 : 0.15;
      rgbSplit(s, W, H, W * 0.02 * amount * burst);
      if (burst === 1) slices(s, W, H, time, amount);
    } else if (e.type === 'vhs') {
      rgbSplit(s, W, H, W * 0.005 * amount);
      scanlines(s.a, W, H, time, amount);
    } else if (e.type === 'motionblur') motionBlur(s, W, H, amount);
  }
}

/* ---------- Dessin d'un clip ---------- */

interface Placement {
  x: number;
  y: number;
  scale: number;
  rot: number;
  alpha: number;
  reveal: number;
}

/** Transformation effective : images clés + animations + effets de mouvement. */
export function placement(clip: Clip, time: number): Placement {
  const local = time - clip.start;
  const m = animMods(clip, local);
  let x = kfValue(clip, 'x', local) + m.dx;
  let y = kfValue(clip, 'y', local) + m.dy;
  let scale = kfValue(clip, 'scale', local) * m.scale;
  for (const e of clip.effects) {
    const amount = e.params.amount ?? 0.6;
    if (e.type === 'shake') {
      const f = Math.floor(time * 30);
      x += (hash(f) - 0.5) * 0.03 * amount;
      y += (hash(f + 91.7) - 0.5) * 0.03 * amount;
    } else if (e.type === 'zoompulse') scale *= 1 + 0.12 * amount * Math.pow(Math.abs(Math.sin(time * Math.PI * 2)), 6);
  }
  return { x, y, scale, rot: kfValue(clip, 'rotation', local) + m.rot, alpha: clamp(kfValue(clip, 'opacity', local) * m.alpha, 0, 1), reveal: m.reveal };
}

/** Taille « naturelle » (échelle 1) du contenu d'un clip sur une sortie W×H. */
export function contentSize(ctx: Ctx2D, clip: Clip, media: MediaAsset | undefined, W: number, H: number): { w: number; h: number; layout?: TextLayout } | null {
  if (clip.kind === 'text') {
    if (!clip.text) return null;
    const layout = layoutText(ctx, clip.text, W, H);
    return { w: layout.width, h: layout.height, layout };
  }
  if (!media || media.kind === 'audio' || media.width <= 0 || media.height <= 0) return null;
  const fit = Math.min(W / media.width, H / media.height);
  return { w: media.width * fit, h: media.height * fit };
}

function activeWord(clip: Clip, local: number): number {
  if (!clip.words) return -1;
  return clip.words.findIndex((w) => local >= w.start && local < w.end);
}

function drawClip(ctx: Ctx2D, v: VisibleClip, W: number, H: number, sources: FrameSources, media: Map<string, MediaAsset>): void {
  const { clip } = v;
  const m = clip.kind === 'media' ? media.get(clip.mediaId) : undefined;
  const s = layers(W, H);
  const size = contentSize(s.a, clip, m, W, H);
  if (!size) return;
  const src = m ? sources.get(clip, m) : null;
  if (clip.kind === 'media' && !src) return;
  const pl = placement(clip, v.sample);
  if (pl.alpha <= 0 && !v.tr) return;
  const { adj, extra } = effectiveAdjust(clip);
  const css = cssFilter(adj, extra);
  const overlays = adj.temperature !== 0 || adj.tint !== 0 || adj.vignette > 0;
  const post = clip.effects.some((e) => e.type !== 'shake' && e.type !== 'zoompulse');
  const cx = W / 2 + pl.x * W;
  const cy = H / 2 + pl.y * H;
  const rot = (pl.rot * Math.PI) / 180;

  // Chemin rapide : une vidéo/image sans traitement particulier est dessinée directement.
  if (src && !overlays && !post && !clip.mask && !clip.chroma && !v.tr) {
    ctx.save();
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    ctx.scale(pl.scale, pl.scale);
    ctx.globalAlpha = pl.alpha;
    if (css) ctx.filter = css;
    try {
      ctx.drawImage(src, -size.w / 2, -size.h / 2, size.w, size.h);
    } catch {
      /* source pas encore décodable */
    }
    ctx.restore();
    return;
  }

  // Chemin complet : le clip est composé sur un calque, traité, puis fusionné dans l'image.
  const L = s.a;
  wipe(L, W, H);
  const place = () => {
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.translate(cx, cy);
    if (rot) L.rotate(rot);
    L.scale(pl.scale, pl.scale);
  };
  place();
  if (css) L.filter = css;
  try {
    if (size.layout && clip.text) drawText(L, clip.text, size.layout, { reveal: pl.reveal, activeWord: activeWord(clip, v.sample - clip.start) });
    else if (src) L.drawImage(src, -size.w / 2, -size.h / 2, size.w, size.h);
  } catch {
    return;
  }
  L.filter = 'none';
  if (clip.chroma) {
    chromaKey(L, clip, W, H);
    place();
  }
  if (overlays) paintOverlays(L, adj, size.w, size.h);
  if (clip.mask) paintMask(L, clip, size.w, size.h);
  L.setTransform(1, 0, 0, 1, 0, 0);
  if (post) postEffects(s, clip, W, H, v.sample);

  ctx.save();
  let alpha = pl.alpha;
  if (v.tr) {
    const { type, role } = v.tr;
    const p = clamp(v.tr.p, 0, 1);
    const e = ease('easeInOut', p);
    if (type === 'fade') alpha *= role === 'in' ? p : 1;
    else if (type === 'black') alpha *= role === 'out' ? clamp(1 - 2 * p, 0, 1) : clamp(2 * p - 1, 0, 1);
    else if (type === 'slide') ctx.translate(role === 'out' ? -e * W : (1 - e) * W, 0);
    else if (type === 'zoom') {
      const k = role === 'out' ? 1 + e * 1.4 : 0.5 + 0.5 * e;
      ctx.translate(W / 2, H / 2);
      ctx.scale(k, k);
      ctx.translate(-W / 2, -H / 2);
      alpha *= role === 'out' ? 1 : p;
    } else if (type === 'blur') {
      ctx.filter = `blur(${((role === 'out' ? p : 1 - p) * H * 0.03).toFixed(1)}px)`;
      alpha *= role === 'out' ? 1 : p;
    } else if (type === 'glitch') {
      if ((role === 'out') !== p < 0.5) alpha = 0;
      else {
        const k = 1 - Math.abs(2 * p - 1);
        rgbSplit(s, W, H, W * 0.03 * k);
        slices(s, W, H, v.sample, k);
      }
    } else if (type === 'wipe' && role === 'in') {
      ctx.beginPath();
      ctx.rect(0, 0, e * W, H);
      ctx.clip();
    }
    // Fondu au noir : le clip sortant s'éteint sur du noir, pas sur le fond du projet.
    if (type === 'black' && role === 'out') {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.globalAlpha = clamp(alpha, 0, 1);
  if (ctx.globalAlpha > 0) ctx.drawImage(L.canvas, 0, 0);
  ctx.restore();
}

function drawBackground(ctx: Ctx2D, project: Project, visible: VisibleClip[], W: number, H: number, sources: FrameSources, media: Map<string, MediaAsset>): void {
  ctx.fillStyle = project.background;
  ctx.fillRect(0, 0, W, H);
  let src: CanvasImageSource | null = null;
  let m: MediaAsset | undefined;
  if (project.bgMode === 'image' && project.bgMediaId) {
    m = media.get(project.bgMediaId);
    src = m ? sources.image(m) : null;
  } else if (project.bgMode === 'blur') {
    // Fond flouté : le clip de la piste principale, agrandi pour remplir le cadre.
    const main = [...visible].reverse().find((v) => v.track.kind === 'main' && v.clip.kind === 'media');
    m = main ? media.get(main.clip.mediaId) : undefined;
    src = main && m ? sources.get(main.clip, m) : null;
  }
  if (!src || !m || m.width <= 0) return;
  const cover = Math.max(W / m.width, H / m.height) * (project.bgMode === 'blur' ? 1.12 : 1);
  ctx.save();
  if (project.bgMode === 'blur') ctx.filter = `blur(${(project.bgBlur * H * 0.05).toFixed(1)}px) brightness(0.72)`;
  try {
    ctx.drawImage(src, (W - m.width * cover) / 2, (H - m.height * cover) / 2, m.width * cover, m.height * cover);
  } catch {
    /* source pas encore décodable */
  }
  ctx.restore();
}

/**
 * UNIQUE fonction de rendu : dessine l'image du projet à l'instant `time`.
 * Utilisée telle quelle par l'aperçu et par l'export, ce qui garantit un export identique à
 * ce qu'on voit. Toutes les grandeurs sont normalisées, donc indépendantes de la résolution.
 */
export function renderFrame(ctx: Ctx2D, project: Project, time: number, width: number, height: number, sources: FrameSources): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const media = new Map(project.media.map((m) => [m.id, m]));
  const visible = visibleClips(project, time);
  drawBackground(ctx, project, visible, width, height, sources, media);
  for (const v of visible) drawClip(ctx, v, width, height, sources, media);
}
