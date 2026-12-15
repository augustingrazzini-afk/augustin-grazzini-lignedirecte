# Reelo — éditeur vidéo web (shorts & vidéos longues)

Éditeur 100 % navigateur : timeline multipiste, aperçu canvas, export MP4, clipping automatique.

## Lancer

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # vérification TypeScript + build de production
```

Navigateur conseillé : Chrome ou Edge récents (WebCodecs). Les autres passent par FFmpeg.wasm.

## Arborescence

```
src/
  core/        types.ts (modèle), project.ts (logique timeline pure), render.ts (renderFrame unique),
               mediaPool.ts, playback.ts (horloge), importMedia.ts, storage.ts (IndexedDB),
               clipping.ts, export/ (audioMix, webcodecs, ffmpeg, index)
  store/       projectStore (+ undo/redo), actions, selection, playback, media, ui, toast
  components/  Home, Editor, TopBar, Preview, ExportDialog, ClipperDialog,
               Sidebar/, Timeline/ (Timeline, Ruler, ClipView), Inspector/, ui/
  workers/     export.worker.ts (VideoEncoder + mp4-muxer), waveform.worker.ts
  hooks/       useShortcuts, useIsMobile
```

## Raccourcis

Espace lecture/pause · S ou Ctrl+B couper · Suppr supprimer · Ctrl+Z / Ctrl+Maj+Z · Ctrl+D dupliquer ·
← / → image par image · Maj+← / → ±1 s · Ctrl+molette zoom · Ctrl+S enregistrer · Ctrl+E exporter

## Fonctionnalités

- **Montage** : pistes texte / calque / vidéo (magnétique) / audio, couper, rogner, dupliquer, aimantation, marqueurs, arrêt sur image, lecture inversée, annuler / rétablir.
- **Clipping** : découpe automatique d'une longue vidéo en shorts verticaux (temps forts ou segments réguliers), export par lot.
- **Texte et stickers** : 20 styles, 10 polices, contour, ombre, fond, animations d'entrée / sortie / boucle, déplacement direct dans l'aperçu.
- **Image** : 12 filtres, 8 réglages, 6 effets, masques, fond vert, fond flou, 7 transitions.
- **Animation** : images clés (position, échelle, rotation, opacité, volume), vitesse 0,1x à 10x, courbes de vitesse.
- **Audio** : volume, fondus, détacher le son, voix off au micro, suppression des silences, marqueurs sur les battements.
- **Sous-titres** : transcription Whisper dans le navigateur (mot à mot, mot actif surligné) ou import `.srt` / `.vtt`.
- **Modèles** : enregistrer un projet comme modèle, dupliquer un projet.
- **Export** : MP4 H.264 (720p, 1080p, 4K, 30/60 i/s, débit réglable), GIF, MP3, WAV, image PNG.

## Limites connues

- Sous-titres automatiques : le modèle (~150 Mo) est téléchargé depuis huggingface.co au premier usage ; il faut donc un accès réseau à ce domaine.
- Changement de vitesse : la hauteur du son suit la vitesse dans le fichier exporté.
- L'audio est encodé en AAC quand le navigateur le propose, sinon en Opus (ou AAC via FFmpeg.wasm).
- Pas de recadrage automatique par suivi de visage, pas d'import de GIF animé.
