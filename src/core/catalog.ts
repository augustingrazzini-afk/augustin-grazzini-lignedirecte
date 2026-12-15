import type { Adjust, TextStyle, TransitionType } from './types';

/** Catalogues : polices, préréglages de texte, filtres, effets, animations, transitions, vitesses. */

export const FONTS = ['Inter Variable', 'Montserrat', 'Poppins', 'Bebas Neue', 'Anton', 'Oswald', 'Playfair Display', 'Pacifico', 'Bangers', 'Roboto Mono'];

export const defaultText = (): TextStyle => ({
  content: 'Votre texte',
  font: 'Montserrat',
  weight: 800,
  italic: false,
  size: 0.055,
  color: '#ffffff',
  strokeColor: '#000000',
  strokeWidth: 0.12,
  shadowColor: '#000000',
  shadowBlur: 0,
  shadowOffset: 0,
  bgColor: '',
  bgOpacity: 1,
  letterSpacing: 0,
  lineHeight: 1.15,
  align: 'center',
  uppercase: false,
  highlightColor: '#facc15',
});

export const neutralAdjust = (): Adjust => ({ brightness: 0, contrast: 0, saturation: 0, exposure: 0, temperature: 0, tint: 0, sharpness: 0, vignette: 0 });

type P = Partial<TextStyle>;
/** 20 préréglages de style de texte. */
export const TEXT_PRESETS: { id: string; name: string; style: P }[] = [
  { id: 'classic', name: 'Classique', style: {} },
  { id: 'clean', name: 'Épuré', style: { font: 'Inter Variable', weight: 600, strokeWidth: 0, shadowBlur: 0.25, shadowOffset: 0.04 } },
  { id: 'impact', name: 'Impact', style: { font: 'Anton', weight: 400, uppercase: true, strokeWidth: 0.14, size: 0.07 } },
  { id: 'yellow', name: 'Jaune choc', style: { font: 'Montserrat', weight: 900, color: '#fde047', uppercase: true, strokeWidth: 0.16 } },
  { id: 'cyan', name: 'Néon cyan', style: { font: 'Poppins', weight: 700, color: '#22d3ee', strokeWidth: 0, shadowColor: '#22d3ee', shadowBlur: 0.5 } },
  { id: 'pink', name: 'Néon rose', style: { font: 'Poppins', weight: 700, color: '#f472b6', strokeWidth: 0, shadowColor: '#ec4899', shadowBlur: 0.5 } },
  { id: 'boxed', name: 'Encadré', style: { font: 'Inter Variable', weight: 700, strokeWidth: 0, bgColor: '#000000', bgOpacity: 0.75 } },
  { id: 'boxwhite', name: 'Étiquette', style: { font: 'Inter Variable', weight: 700, color: '#111111', strokeWidth: 0, bgColor: '#ffffff' } },
  { id: 'boxyellow', name: 'Surligné', style: { font: 'Montserrat', weight: 800, color: '#111111', strokeWidth: 0, bgColor: '#facc15' } },
  { id: 'boxred', name: 'Alerte', style: { font: 'Oswald', weight: 700, uppercase: true, strokeWidth: 0, bgColor: '#dc2626' } },
  { id: 'bebas', name: 'Affiche', style: { font: 'Bebas Neue', weight: 400, size: 0.085, letterSpacing: 0.04, strokeWidth: 0, shadowBlur: 0.15, shadowOffset: 0.05 } },
  { id: 'comic', name: 'Comics', style: { font: 'Bangers', weight: 400, color: '#fde047', strokeColor: '#111111', strokeWidth: 0.18, size: 0.075 } },
  { id: 'script', name: 'Manuscrit', style: { font: 'Pacifico', weight: 400, strokeWidth: 0, shadowBlur: 0.2, shadowOffset: 0.05 } },
  { id: 'serif', name: 'Élégant', style: { font: 'Playfair Display', weight: 700, italic: true, strokeWidth: 0, shadowBlur: 0.3 } },
  { id: 'mono', name: 'Terminal', style: { font: 'Roboto Mono', weight: 700, color: '#4ade80', strokeWidth: 0, bgColor: '#000000', bgOpacity: 0.8, size: 0.04 } },
  { id: 'outline', name: 'Contour', style: { font: 'Montserrat', weight: 900, color: '#000000', strokeColor: '#ffffff', strokeWidth: 0.1, uppercase: true } },
  { id: 'wide', name: 'Espacé', style: { font: 'Oswald', weight: 500, uppercase: true, letterSpacing: 0.3, strokeWidth: 0, size: 0.04 } },
  { id: 'green', name: 'Vert vif', style: { font: 'Montserrat', weight: 900, color: '#4ade80', uppercase: true, strokeWidth: 0.16 } },
  { id: 'shadow3d', name: 'Relief', style: { font: 'Anton', weight: 400, strokeWidth: 0, shadowColor: '#f43f5e', shadowBlur: 0, shadowOffset: 0.08, uppercase: true, size: 0.07 } },
  { id: 'soft', name: 'Doux', style: { font: 'Poppins', weight: 500, color: '#fef3c7', strokeWidth: 0, shadowBlur: 0.35, shadowOffset: 0.03 } },
];

/** Styles de sous-titres (mot en cours surligné). */
export const CAPTION_PRESETS: { id: string; name: string; style: P }[] = [
  { id: 'viral', name: 'Viral', style: { font: 'Montserrat', weight: 900, uppercase: true, strokeWidth: 0.16, highlightColor: '#facc15', size: 0.05 } },
  { id: 'green', name: 'Vert', style: { font: 'Montserrat', weight: 900, uppercase: true, strokeWidth: 0.16, highlightColor: '#4ade80', size: 0.05 } },
  { id: 'boxed', name: 'Bandeau', style: { font: 'Inter Variable', weight: 700, strokeWidth: 0, bgColor: '#000000', bgOpacity: 0.7, highlightColor: '#22d3ee', size: 0.04 } },
  { id: 'impact', name: 'Impact', style: { font: 'Anton', weight: 400, uppercase: true, strokeWidth: 0.14, highlightColor: '#f472b6', size: 0.06 } },
  { id: 'comic', name: 'Comics', style: { font: 'Bangers', weight: 400, strokeWidth: 0.18, highlightColor: '#fde047', size: 0.06 } },
  { id: 'sober', name: 'Sobre', style: { font: 'Inter Variable', weight: 600, strokeWidth: 0, shadowBlur: 0.3, shadowOffset: 0.04, highlightColor: '#ffffff', size: 0.038 } },
];

export const STICKERS = '😀 😂 🤣 😍 🥰 😎 🤩 🥳 😭 😱 🤯 😡 🤔 🙌 👏 👍 👎 💪 🙏 👀 🔥 💯 ✨ ⭐ 💥 ❤️ 💔 💸 💰 🎉 🎁 🏆 🚀 ⚡ 🎯 ✅ ❌ ⚠️ ❓ ❗ 👉 👈 👆 👇 ➡️ ⬅️ ⬆️ ⬇️ 📈 📉 📌 🔔 🎬 🎵 📱 💡 🧠 🕒 🍕 ☕'.split(' ');

export interface FilterPreset {
  id: string;
  name: string;
  adjust: Partial<Adjust>;
  /** Filtres CSS supplémentaires à pleine intensité. */
  sepia?: number;
  grayscale?: number;
  hue?: number;
}
export const FILTERS: FilterPreset[] = [
  { id: 'vivid', name: 'Vif', adjust: { saturation: 0.35, contrast: 0.15 } },
  { id: 'warm', name: 'Chaud', adjust: { temperature: 0.45, saturation: 0.1 } },
  { id: 'cold', name: 'Froid', adjust: { temperature: -0.45, contrast: 0.08 } },
  { id: 'cinema', name: 'Cinéma', adjust: { contrast: 0.25, saturation: -0.15, temperature: -0.15, vignette: 0.45 } },
  { id: 'fade', name: 'Délavé', adjust: { contrast: -0.25, brightness: 0.1, saturation: -0.2 } },
  { id: 'bw', name: 'Noir & blanc', adjust: { contrast: 0.15 }, grayscale: 1 },
  { id: 'sepia', name: 'Sépia', adjust: { contrast: 0.05 }, sepia: 0.8 },
  { id: 'vintage', name: 'Vintage', adjust: { temperature: 0.3, contrast: -0.1, saturation: -0.25, vignette: 0.5 }, sepia: 0.3 },
  { id: 'dream', name: 'Rêve', adjust: { brightness: 0.1, saturation: 0.2, tint: 0.3 } },
  { id: 'night', name: 'Nuit', adjust: { brightness: -0.15, temperature: -0.5, contrast: 0.2, vignette: 0.4 } },
  { id: 'pop', name: 'Pop', adjust: { saturation: 0.6, contrast: 0.2 }, hue: 12 },
  { id: 'matte', name: 'Mat', adjust: { contrast: -0.15, saturation: -0.1, exposure: 0.08 } },
];

export const EFFECTS: { id: string; name: string }[] = [
  { id: 'shake', name: 'Tremblement' },
  { id: 'glitch', name: 'Glitch' },
  { id: 'zoompulse', name: 'Zoom pulsé' },
  { id: 'vhs', name: 'VHS' },
  { id: 'motionblur', name: 'Flou de mouvement' },
  { id: 'rgbsplit', name: 'Séparation RVB' },
];

export const TRANSITIONS: { id: TransitionType; name: string }[] = [
  { id: 'fade', name: 'Fondu' },
  { id: 'black', name: 'Fondu au noir' },
  { id: 'slide', name: 'Glisser' },
  { id: 'zoom', name: 'Zoom' },
  { id: 'blur', name: 'Flou' },
  { id: 'glitch', name: 'Glitch' },
  { id: 'wipe', name: 'Volet' },
];

export interface AnimDef {
  id: string;
  name: string;
  /** Réservée aux clips texte. */
  textOnly?: boolean;
}
export const ANIMS_IN: AnimDef[] = [
  { id: 'fade', name: 'Fondu' },
  { id: 'zoomin', name: 'Zoom avant' },
  { id: 'zoomout', name: 'Zoom arrière' },
  { id: 'slideleft', name: 'Glisser ←' },
  { id: 'slideright', name: 'Glisser →' },
  { id: 'slideup', name: 'Glisser ↑' },
  { id: 'slidedown', name: 'Glisser ↓' },
  { id: 'rotate', name: 'Rotation' },
  { id: 'pop', name: 'Pop' },
  { id: 'bounce', name: 'Rebond' },
  { id: 'spinzoom', name: 'Vrille + zoom' },
  { id: 'typewriter', name: 'Machine à écrire', textOnly: true },
];
export const ANIMS_OUT: AnimDef[] = ANIMS_IN.filter((a) => a.id !== 'bounce');
export const ANIMS_LOOP: AnimDef[] = [
  { id: 'pulse', name: 'Pulsation' },
  { id: 'wiggle', name: 'Vibration' },
  { id: 'float', name: 'Flottement' },
  { id: 'swing', name: 'Balancier' },
  { id: 'blink', name: 'Clignotement' },
];

/**
 * Courbes de vitesse : vitesse relative échantillonnée le long du clip (0 → 1).
 * Elles sont normalisées à l'usage (moyenne = 1) : la courbe redistribue la vitesse
 * sans changer la durée du clip ni la portion de source utilisée.
 */
export const SPEED_CURVES: { id: string; name: string; points: number[] }[] = [
  { id: 'montage', name: 'Montage', points: [2.2, 0.5, 2.2, 0.5, 2.2, 0.5, 2.2] },
  { id: 'hero', name: 'Héros', points: [2.5, 2.5, 0.35, 0.35, 2.5, 2.5] },
  { id: 'bullet', name: 'Bullet', points: [0.4, 0.4, 3, 3, 0.4, 0.4] },
  { id: 'flashin', name: 'Flash entrée', points: [4, 1.5, 0.8, 0.7, 0.7] },
  { id: 'flashout', name: 'Flash sortie', points: [0.7, 0.7, 0.8, 1.5, 4] },
  { id: 'jump', name: 'Saccade', points: [0.5, 3, 0.5, 3, 0.5, 3, 0.5] },
];
