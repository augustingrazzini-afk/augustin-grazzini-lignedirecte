import { importFiles } from './importMedia';
import { clipType, isActive, mainTrack, sourceTime } from './project';
import { insertFreeze } from '../store/actions';
import { useMedia } from '../store/mediaStore';
import { usePlayback } from '../store/playbackStore';
import { useProject } from '../store/projectStore';
import { useSelection } from '../store/selectionStore';
import { toast } from '../store/toastStore';

const FREEZE_SECONDS = 3;

/**
 * Arrêt sur image : capture l'image vidéo sous la tête de lecture, l'importe comme image,
 * coupe le clip à cet endroit et insère 3 s d'image fixe.
 */
export async function freezeFrame(): Promise<void> {
  const project = useProject.getState().project;
  if (!project) return;
  const t = usePlayback.getState().time;
  const sel = useSelection.getState().ids;
  const under = project.clips.filter((c) => isActive(c, t) && clipType(project, c) === 'video');
  const clip = under.find((c) => sel.includes(c.id)) ?? under.find((c) => c.trackId === mainTrack(project)?.id) ?? under[0];
  const url = clip && useMedia.getState().resources[clip.mediaId]?.url;
  if (!clip || !url) return toast.info('Placez la tête de lecture sur un clip vidéo.');

  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener('loadeddata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('lecture impossible')), { once: true });
    });
    await new Promise<void>((resolve) => {
      video.addEventListener('seeked', () => resolve(), { once: true });
      video.currentTime = Math.max(0, Math.min(sourceTime(clip, t), video.duration - 0.01));
    });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) throw new Error('capture impossible');
    const [asset] = await importFiles([new File([blob], `arret-${Math.round(t * 100) / 100}s.png`, { type: 'image/png' })], true);
    if (asset) insertFreeze(clip.id, asset.id, FREEZE_SECONDS);
  } catch {
    toast.error('Arrêt sur image impossible sur ce clip.');
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
