import clsx from 'clsx';
import { Clock, Copy, Film, LayoutTemplate, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { openProject } from '../App';
import { RATIOS, createProject, formatDuration, ratioValue } from '../core/project';
import { cleanupOrphans, copyProject, deleteProject, listProjects, saveProject } from '../core/storage';
import type { ProjectSummary, Ratio } from '../core/types';
import { toast } from '../store/toastStore';
import { Logo } from './Logo';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

const RATIO_HINT: Record<Ratio, string> = {
  '9:16': 'Shorts · Reels · TikTok',
  '16:9': 'YouTube · paysage',
  '1:1': 'Carré',
  '4:5': 'Feed portrait',
  '3:4': 'Portrait',
};

/** Petit rectangle aux proportions du format. */
export function RatioShape({ ratio, size = 36, active }: { ratio: Ratio; size?: number; active?: boolean }) {
  const a = ratioValue(ratio);
  const w = a >= 1 ? size : size * a;
  const h = a >= 1 ? size / a : size;
  return <div style={{ width: w, height: h }} className={clsx('rounded-[3px] border-2 transition', active ? 'border-accent bg-accent/20' : 'border-mute/70')} />;
}

function NewProjectDialog({ onClose }: { onClose(): void }) {
  const [name, setName] = useState('');
  const [ratio, setRatio] = useState<Ratio>('9:16');
  const create = async () => {
    const p = createProject(name.trim() || 'Projet sans titre', ratio);
    try {
      await saveProject(p);
      openProject(p.id);
    } catch {
      toast.error('Impossible de créer le projet (stockage du navigateur indisponible).');
    }
  };
  return (
    <Dialog title="Nouveau projet" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label className="mb-1.5 block text-xs text-mute" htmlFor="pname">
          Nom du projet
        </label>
        <input
          id="pname"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Projet sans titre"
          className="mb-5 h-9 w-full rounded border border-line bg-bg px-3 text-sm outline-none transition focus:border-accent"
        />
        <div className="mb-1.5 text-xs text-mute">Format</div>
        <div className="mb-6 grid grid-cols-5 gap-2">
          {RATIOS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRatio(r)}
              aria-pressed={ratio === r}
              className={clsx(
                'flex h-[84px] flex-col items-center justify-end gap-1.5 rounded border pb-2 transition',
                ratio === r ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-bg text-ink/80 hover:border-mute',
              )}
            >
              <div className="flex flex-1 items-center">
                <RatioShape ratio={r} size={34} active={ratio === r} />
              </div>
              <span className="text-xs font-semibold">{r}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-mute">{RATIO_HINT[ratio]}</span>
          <Button variant="primary" type="submit">
            Créer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function Home() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [tab, setTab] = useState<'projects' | 'templates'>('projects');

  const refresh = () =>
    listProjects().then(setProjects, () => {
      setProjects([]);
      toast.error('Stockage du navigateur inaccessible.');
    });
  useEffect(() => {
    void refresh();
    void cleanupOrphans().catch(() => undefined);
  }, []);

  const remove = async (id: string) => {
    await deleteProject(id);
    setConfirm(null);
    void refresh();
    toast.info('Supprimé');
  };
  const duplicate = async (p: ProjectSummary, asTemplate: boolean) => {
    try {
      await copyProject(p.id, asTemplate ? p.name : `${p.name} (copie)`, asTemplate);
      void refresh();
      toast.success(asTemplate ? 'Modèle enregistré' : 'Projet dupliqué');
    } catch {
      toast.error('Copie impossible (stockage du navigateur plein ?).');
    }
  };
  /** Un modèle n'est jamais ouvert directement : on travaille sur une copie. */
  const open = async (p: ProjectSummary) => {
    if (!p.isTemplate) return openProject(p.id);
    const copy = await copyProject(p.id, p.name, false).catch(() => null);
    if (copy) openProject(copy.id);
    else toast.error('Impossible de créer un projet depuis ce modèle.');
  };
  const templates = (projects ?? []).filter((p) => p.isTemplate);
  const shown = (projects ?? []).filter((p) => p.isTemplate === (tab === 'templates'));

  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-5 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <Logo size={26} />
          <span className="text-[15px] font-bold tracking-tight">Reelo</span>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> Nouveau projet
        </Button>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="mb-1 flex items-center gap-1" role="tablist">
          {(['projects', 'templates'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={clsx('rounded px-3 py-1.5 text-xl font-semibold transition', tab === t ? 'text-ink' : 'text-mute hover:text-ink/80')}
            >
              {t === 'projects' ? 'Mes projets' : `Modèles${templates.length ? ` (${templates.length})` : ''}`}
            </button>
          ))}
        </div>
        <p className="mb-6 px-3 text-sm text-mute">
          {tab === 'projects' ? 'Tout est enregistré dans ce navigateur, automatiquement.' : 'Un modèle garde le montage, les textes et les réglages. L’ouvrir crée un nouveau projet.'}
        </p>

        {projects === null ? (
          <div className="text-sm text-mute">Chargement…</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {tab === 'templates' && shown.length === 0 && (
              <p className="col-span-full px-3 text-sm text-mute">Aucun modèle. Sur un projet, cliquez sur l’icône modèle pour l’enregistrer ici.</p>
            )}
            {tab === 'projects' && <button
              onClick={() => setCreating(true)}
              className="flex aspect-[4/5] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line text-mute transition hover:border-accent hover:bg-accent/5 hover:text-accent"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-panel2">
                <Plus size={22} />
              </span>
              <span className="text-sm font-medium">Nouveau projet</span>
            </button>}
            {shown.map((p) => (
              <div key={p.id} className="group relative flex aspect-[4/5] flex-col overflow-hidden rounded-lg border border-line bg-panel transition hover:border-mute">
                <button className="flex flex-1 items-center justify-center bg-bg/60" onClick={() => void open(p)} aria-label={p.isTemplate ? `Utiliser le modèle ${p.name}` : `Ouvrir ${p.name}`}>
                  <RatioShape ratio={p.ratio} size={64} />
                </button>
                <button className="px-3 py-2.5 text-left" onClick={() => void open(p)} tabIndex={-1}>
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="mt-1 flex items-center gap-2.5 text-[11px] text-mute">
                    <span className="flex items-center gap-1">
                      <Film size={11} /> {p.ratio}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={11} /> {formatDuration(p.duration)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-mute">
                    {new Date(p.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </button>
                <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
                  {!p.isTemplate && (
                    <>
                      <button aria-label={`Dupliquer ${p.name}`} title="Dupliquer" onClick={() => void duplicate(p, false)} className="rounded bg-black/60 p-1.5 text-ink/70 transition hover:bg-accent hover:text-black">
                        <Copy size={14} />
                      </button>
                      <button aria-label={`Enregistrer ${p.name} comme modèle`} title="Enregistrer comme modèle" onClick={() => void duplicate(p, true)} className="rounded bg-black/60 p-1.5 text-ink/70 transition hover:bg-accent hover:text-black">
                        <LayoutTemplate size={14} />
                      </button>
                    </>
                  )}
                  <button aria-label={`Supprimer ${p.name}`} title="Supprimer" onClick={() => setConfirm(p.id)} className="rounded bg-black/60 p-1.5 text-ink/70 transition hover:bg-red-500 hover:text-white">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {creating && <NewProjectDialog onClose={() => setCreating(false)} />}
      {confirm && (
        <Dialog title="Supprimer ?" onClose={() => setConfirm(null)}>
          <p className="mb-5 text-sm text-ink/80">Cet élément sera définitivement supprimé de ce navigateur, avec les médias qu’aucun autre projet n’utilise.</p>
          <div className="flex justify-end gap-2">
            <Button variant="subtle" onClick={() => setConfirm(null)}>
              Annuler
            </Button>
            <Button variant="danger" onClick={() => void remove(confirm)}>
              Supprimer
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
