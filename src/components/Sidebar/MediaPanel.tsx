import { FileAudio, Loader2, Plus, Scissors, Upload, X } from 'lucide-react';
import { useRef } from 'react';
import { importFiles } from '../../core/importMedia';
import { formatDuration } from '../../core/project';
import type { MediaAsset } from '../../core/types';
import { addMediaToTimeline, removeMedia } from '../../store/actions';
import { useMedia } from '../../store/mediaStore';
import { useProject } from '../../store/projectStore';
import { useUi } from '../../store/uiStore';
import { VoiceOver } from './Panels';

export const MEDIA_MIME = 'application/x-reelo-media';

function Thumb({ asset }: { asset: MediaAsset }) {
  const thumbUrl = useMedia((s) => s.resources[asset.id]?.thumbUrl);
  if (asset.kind === 'audio') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0e3a44] text-accent">
        <FileAudio size={22} />
      </div>
    );
  }
  const t = asset.thumbs;
  if (!thumbUrl || !t) return <div className="h-full w-full animate-pulse bg-panel2" />;
  const idx = Math.floor(t.count / 2);
  return (
    <div className="flex h-full w-full items-center justify-center bg-black">
      <div
        className="h-full max-w-full"
        style={{
          aspectRatio: `${t.tileW} / ${t.tileH}`,
          backgroundImage: `url(${thumbUrl})`,
          backgroundSize: `${t.count * 100}% 100%`,
          backgroundPosition: t.count > 1 ? `${(idx / (t.count - 1)) * 100}% 0` : '0 0',
        }}
      />
    </div>
  );
}

function Card({ asset }: { asset: MediaAsset }) {
  const add = () => {
    addMediaToTimeline(asset.id);
    useUi.getState().set({ mobilePanel: false });
  };
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(MEDIA_MIME, asset.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onDoubleClick={add}
      title={`${asset.name} — glissez sur la timeline`}
      className="group relative cursor-grab overflow-hidden rounded border border-line bg-panel2 transition hover:border-mute active:cursor-grabbing"
    >
      <div className="h-[72px]">
        <Thumb asset={asset} />
      </div>
      {asset.kind !== 'image' && (
        <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[10px] font-medium tabular-nums">{formatDuration(asset.duration)}</span>
      )}
      <button
        aria-label={`Retirer ${asset.name}`}
        onClick={() => removeMedia(asset.id)}
        className="absolute right-1 top-1 rounded bg-black/70 p-0.5 text-ink/80 opacity-0 transition hover:bg-red-500 hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
      >
        <X size={12} />
      </button>
      <button
        aria-label={`Ajouter ${asset.name} à la timeline`}
        onClick={add}
        className="absolute bottom-[26px] right-1 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-black opacity-0 shadow transition hover:scale-110 focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
      >
        <Plus size={15} strokeWidth={3} />
      </button>
      {asset.kind === 'video' && (
        <button
          aria-label={`Clipping de ${asset.name}`}
          title="Clipping : découper en shorts"
          onClick={() => useUi.getState().set({ clipperMediaId: asset.id, mobilePanel: false })}
          className="absolute bottom-[26px] left-1 flex h-6 items-center gap-1 rounded-full bg-black/75 px-2 text-[10px] font-semibold text-accent opacity-0 shadow transition hover:bg-accent hover:text-black focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
        >
          <Scissors size={11} /> Clips
        </button>
      )}
      <div className="truncate px-1.5 py-1 text-[11px] text-ink/80">{asset.name}</div>
    </div>
  );
}

/** Bibliothèque : import (bouton ou glisser-déposer) et liste des médias du projet. */
export function MediaPanel({ mode }: { mode: 'visual' | 'audio' }) {
  const media = useProject((s) => s.project?.media);
  const importing = useMedia((s) => s.importing);
  const input = useRef<HTMLInputElement>(null);
  const firstVideo = mode === 'visual' ? [...(media ?? [])].filter((m) => m.kind === 'video').sort((a, b) => b.duration - a.duration)[0] : undefined;
  const list = (media ?? []).filter((m) => (mode === 'audio' ? m.kind === 'audio' : m.kind !== 'audio'));

  return (
    <div className="flex h-full flex-col">
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={mode === 'audio' ? 'audio/*' : 'video/*,image/*,audio/*'}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) void importFiles(files);
        }}
      />
      <button
        onClick={() => input.current?.click()}
        className="mb-3 flex h-[76px] shrink-0 flex-col items-center justify-center gap-1.5 rounded border border-dashed border-line text-mute transition hover:border-accent hover:bg-accent/5 hover:text-accent"
      >
        {importing > 0 ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
        <span className="text-xs font-medium">{importing > 0 ? 'Import en cours…' : 'Importer'}</span>
        <span className="text-[10px] opacity-70">{mode === 'audio' ? 'MP3, WAV, M4A…' : 'ou déposez vos fichiers ici'}</span>
      </button>
      {mode === 'audio' && <VoiceOver />}
      {firstVideo && (
        <button
          onClick={() => useUi.getState().set({ clipperMediaId: firstVideo.id, mobilePanel: false })}
          className="mb-3 flex h-9 shrink-0 items-center justify-center gap-2 rounded border border-accent/40 bg-accent/10 text-xs font-semibold text-accent transition hover:bg-accent/20"
        >
          <Scissors size={14} /> Clipping : découper en shorts
        </button>
      )}
      {list.length === 0 ? (
        <p className="px-2 pt-6 text-center text-xs leading-relaxed text-mute">
          {mode === 'audio' ? 'Aucun son importé.' : 'Aucun média. Importez des vidéos ou des images pour commencer.'}
        </p>
      ) : (
        <div className="grid min-h-0 grid-cols-2 content-start gap-2 overflow-y-auto pb-2 max-md:grid-cols-3">
          {list.map((m) => (
            <Card key={m.id} asset={m} />
          ))}
        </div>
      )}
    </div>
  );
}
