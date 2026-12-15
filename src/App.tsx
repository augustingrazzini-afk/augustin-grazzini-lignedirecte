import { useSyncExternalStore } from 'react';
import { Editor } from './components/Editor';
import { Home } from './components/Home';
import { Toaster } from './components/ui/Toaster';

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export const openProject = (id: string): void => void (window.location.hash = `#/p/${id}`);
export const goHome = (): void => void (window.location.hash = '#/');

/** Routage minimal par hash : #/ = accueil, #/p/<id> = éditeur. */
export function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const id = /^#\/p\/([\w-]+)/.exec(hash)?.[1];
  return (
    <>
      {id ? <Editor key={id} projectId={id} /> : <Home />}
      <Toaster />
    </>
  );
}
