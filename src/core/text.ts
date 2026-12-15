import type { TextStyle } from './types';
import type { Ctx2D } from './render';

export interface TextToken {
  text: string;
  x: number;
  w: number;
  /** Index du mot dans le texte (pour le surlignage des sous-titres). */
  index: number;
  /** Nombre de caractères avant ce mot (machine à écrire). */
  chars: number;
}
export interface TextLayout {
  lines: { tokens: TextToken[]; w: number }[];
  width: number;
  height: number;
  fontPx: number;
  lineH: number;
  padX: number;
  padY: number;
  totalChars: number;
}

export const fontString = (s: TextStyle, px: number): string => `${s.italic ? 'italic ' : ''}${s.weight} ${px}px "${s.font}", "Inter Variable", sans-serif`;

type SpacedCtx = Ctx2D & { letterSpacing?: string };

/* ---------- Chargement des polices ---------- */
const requested = new Set<string>();
let onLoaded: (() => void) | null = null;
export const setFontListener = (cb: () => void): void => void (onLoaded = cb);

/** Déclenche le chargement de la police (une fois) ; redemande un rendu quand elle arrive. */
export function ensureFont(s: TextStyle): Promise<unknown> {
  const key = fontString(s, 40);
  if (requested.has(key) || typeof document === 'undefined') return Promise.resolve();
  requested.add(key);
  return document.fonts.load(key, s.content || 'A').then(
    () => onLoaded?.(),
    () => undefined,
  );
}

/**
 * Mise en page : retours à la ligne explicites + automatiques (90 % de la largeur), mot par mot.
 * Le même résultat sert au rendu, à la boîte de sélection de l'aperçu et aux animations.
 */
export function layoutText(ctx: Ctx2D, s: TextStyle, W: number, H: number): TextLayout {
  void ensureFont(s);
  const fontPx = Math.max(4, s.size * H);
  ctx.font = fontString(s, fontPx);
  const spaced = ctx as SpacedCtx;
  if ('letterSpacing' in spaced) spaced.letterSpacing = `${s.letterSpacing * fontPx}px`;
  const space = ctx.measureText(' ').width;
  const maxW = W * 0.9;
  const lines: TextLayout['lines'] = [];
  let index = 0;
  let chars = 0;
  const content = s.uppercase ? s.content.toUpperCase() : s.content;
  for (const raw of content.split('\n')) {
    let cur: TextToken[] = [];
    let x = 0;
    const push = () => {
      lines.push({ tokens: cur, w: Math.max(0, x - space) });
      cur = [];
      x = 0;
    };
    for (const word of raw.split(/\s+/).filter(Boolean)) {
      const w = ctx.measureText(word).width;
      if (cur.length && x + w > maxW) push();
      cur.push({ text: word, x, w, index: index++, chars });
      chars += word.length;
      x += w + space;
    }
    push();
  }
  if ('letterSpacing' in spaced) spaced.letterSpacing = '0px';
  const lineH = fontPx * s.lineHeight;
  const padX = s.bgColor ? fontPx * 0.35 : 0;
  const padY = s.bgColor ? fontPx * 0.18 : 0;
  const width = Math.max(1, ...lines.map((l) => l.w)) + padX * 2;
  const height = lines.length * lineH + padY * 2;
  return { lines, width, height, fontPx, lineH, padX, padY, totalChars: chars };
}

function roundRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Dessine le texte centré sur l'origine (la transformation est posée par l'appelant). */
export function drawText(ctx: Ctx2D, s: TextStyle, L: TextLayout, opts: { reveal: number; activeWord: number }): void {
  const { fontPx, lineH } = L;
  const visibleChars = opts.reveal >= 1 ? Infinity : Math.floor(L.totalChars * opts.reveal);
  ctx.save();
  if (s.bgColor) {
    ctx.globalAlpha *= s.bgOpacity;
    ctx.fillStyle = s.bgColor;
    roundRect(ctx, -L.width / 2, -L.height / 2, L.width, L.height, fontPx * 0.22);
    ctx.fill();
    ctx.globalAlpha /= s.bgOpacity || 1;
  }
  ctx.font = fontString(s, fontPx);
  const spaced = ctx as SpacedCtx;
  if ('letterSpacing' in spaced) spaced.letterSpacing = `${s.letterSpacing * fontPx}px`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  const inner = L.width - L.padX * 2;
  // Deux passes (contour puis remplissage) pour que le contour d'un mot ne recouvre jamais son voisin.
  for (const pass of ['stroke', 'fill'] as const) {
    if (pass === 'stroke' && s.strokeWidth <= 0) continue;
    const shadowHere = (s.shadowBlur > 0 || s.shadowOffset > 0) && (pass === 'stroke' || s.strokeWidth <= 0);
    ctx.shadowColor = shadowHere ? s.shadowColor : 'transparent';
    ctx.shadowBlur = shadowHere ? s.shadowBlur * fontPx : 0;
    ctx.shadowOffsetX = ctx.shadowOffsetY = shadowHere ? s.shadowOffset * fontPx : 0;
    L.lines.forEach((line, li) => {
      const left = s.align === 'left' ? -inner / 2 : s.align === 'right' ? inner / 2 - line.w : -line.w / 2;
      const y = -L.height / 2 + L.padY + lineH * (li + 0.5);
      for (const tok of line.tokens) {
        if (tok.chars >= visibleChars) continue;
        const text = tok.chars + tok.text.length > visibleChars ? tok.text.slice(0, visibleChars - tok.chars) : tok.text;
        if (pass === 'stroke') {
          ctx.strokeStyle = s.strokeColor;
          ctx.lineWidth = s.strokeWidth * fontPx * 2;
          ctx.strokeText(text, left + tok.x, y);
        } else {
          ctx.fillStyle = tok.index === opts.activeWord ? s.highlightColor : s.color;
          ctx.fillText(text, left + tok.x, y);
        }
      }
    });
  }
  ctx.restore();
  if ('letterSpacing' in spaced) spaced.letterSpacing = '0px';
}
