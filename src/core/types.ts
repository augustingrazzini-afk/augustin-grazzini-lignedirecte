/**
 * Modèle de données — entièrement sérialisable en JSON.
 * Le même objet Project alimente l'aperçu ET l'export (voir core/render.ts).
 * Tous les temps sont en secondes (float) ; les frames ne sont calculées qu'au rendu.
 */

export type Ratio = '9:16' | '16:9' | '1:1' | '4:5' | '3:4';
export type MediaKind = 'video' | 'image' | 'audio';
export type TrackKind = 'main' | 'overlay' | 'text' | 'audio';
/** 'media' = vidéo/image/son issu d'un fichier ; 'text' = texte, sticker (emoji) ou sous-titre. */
export type ClipKind = 'media' | 'text';

/** Bande de miniatures (sprite horizontal) générée à l'import. */
export interface ThumbStrip {
  count: number;
  /** Intervalle en secondes entre deux miniatures. */
  interval: number;
  tileW: number;
  tileH: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  mime: string;
  size: number;
  /** Durée source en secondes ; 0 pour une image fixe. */
  duration: number;
  width: number;
  height: number;
  thumbs?: ThumbStrip;
  /** Nombre de pics de forme d'onde par seconde (les pics sont stockés à part). */
  peaksPerSec?: number;
}

/** Position/échelle normalisées : x,y en fraction du canvas (0 = centre), scale relatif au « contain ». */
export interface Transform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export type KeyframeProp = 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'volume';
export type Easing = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

/** Image clé : valeur d'une propriété à un instant `time` relatif au début du clip. */
export interface Keyframe {
  id: string;
  prop: KeyframeProp;
  time: number;
  value: number;
  easing: Easing;
}

/** Effet visuel appliqué au clip (voir core/catalog.ts). `params.amount` = intensité 0 → 1. */
export interface Effect {
  id: string;
  type: string;
  params: Record<string, number>;
}

export interface TextStyle {
  content: string;
  font: string;
  weight: number;
  italic: boolean;
  /** Taille en fraction de la hauteur du canvas (indépendante de la résolution). */
  size: number;
  color: string;
  strokeColor: string;
  /** Épaisseur du contour en fraction de la taille de police (0 = aucun). */
  strokeWidth: number;
  shadowColor: string;
  /** Ombre : flou et décalage en fraction de la taille de police (0 = aucune). */
  shadowBlur: number;
  shadowOffset: number;
  /** Fond derrière le texte ('' = aucun). */
  bgColor: string;
  bgOpacity: number;
  /** Interlettrage en em. */
  letterSpacing: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  uppercase: boolean;
  /** Couleur du mot en cours (sous-titres mot à mot). */
  highlightColor: string;
}

/** Mot horodaté d'un sous-titre ; temps relatifs au début du clip. */
export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Anim {
  type: string;
  duration: number;
}

/** Réglages d'image, de -1 à 1 (0 = neutre) ; netteté et vignette de 0 à 1. */
export interface Adjust {
  brightness: number;
  contrast: number;
  saturation: number;
  exposure: number;
  temperature: number;
  tint: number;
  sharpness: number;
  vignette: number;
}

export type MaskType = 'circle' | 'rect' | 'line' | 'mirror';
export interface Mask {
  type: MaskType;
  /** Taille relative (0 → 1) et contour progressif (0 → 1). */
  size: number;
  feather: number;
  invert: boolean;
}

export interface ChromaKey {
  color: string;
  tolerance: number;
  softness: number;
}

export type TransitionType = 'fade' | 'black' | 'slide' | 'zoom' | 'blur' | 'glitch' | 'wipe';
/** Transition entre ce clip et le suivant sur la piste principale. */
export interface Transition {
  type: TransitionType;
  duration: number;
}

export interface Clip {
  id: string;
  kind: ClipKind;
  trackId: string;
  /** Média source ('' pour un clip texte). */
  mediaId: string;
  /** Position sur la timeline. */
  start: number;
  /** Durée sur la timeline. */
  duration: number;
  /** Point d'entrée dans le média source. */
  trimStart: number;
  speed: number;
  volume: number;
  muted: boolean;
  transform: Transform;
  keyframes: Keyframe[];
  effects: Effect[];
  /** Fondus sonores en secondes. */
  fadeIn: number;
  fadeOut: number;
  /** Lecture à l'envers. */
  reversed: boolean;
  /** Courbe de vitesse (id de core/catalog.ts) ; absente = vitesse constante. */
  speedCurve?: string;
  text?: TextStyle;
  words?: Word[];
  adjust?: Adjust;
  /** Filtre prédéfini (id) et son intensité 0 → 1. */
  filter?: string;
  filterAmount?: number;
  animIn?: Anim;
  animOut?: Anim;
  animLoop?: Anim;
  transition?: Transition;
  mask?: Mask;
  chroma?: ChromaKey;
}

export interface Track {
  id: string;
  kind: TrackKind;
  name: string;
  muted: boolean;
  hidden: boolean;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  ratio: Ratio;
  fps: number;
  background: string;
  /** Fond : couleur unie, clip principal flouté, ou image. */
  bgMode: 'color' | 'blur' | 'image';
  bgBlur: number;
  bgMediaId?: string;
  /** Marqueurs (temps en secondes), ex. battements de la musique. */
  markers: number[];
  /** Modèle réutilisable (listé à part sur l'accueil). */
  isTemplate?: boolean;
  /** Ordre d'affichage de haut en bas ; le rendu empile de bas en haut. */
  tracks: Track[];
  clips: Clip[];
  media: MediaAsset[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  ratio: Ratio;
  updatedAt: number;
  duration: number;
  clipCount: number;
  isTemplate: boolean;
}
