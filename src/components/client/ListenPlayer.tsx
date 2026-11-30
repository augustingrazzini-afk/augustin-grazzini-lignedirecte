"use client";
import { useEffect, useRef, useState } from "react";

const BARS = 56;
/** Hauteur de chaque barre de l'onde (fixe par enregistrement, pour un dessin stable). */
const shape = (seed: string) => {
  let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: BARS }, (_, i) => { h = (h * 1664525 + 1013904223) >>> 0; return 22 + Math.round(((h >>> 8) % 100) * 0.55 + Math.abs(Math.sin(i / 3.5)) * 23); });
};
const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");

/**
 * Enregistrements déjà téléchargés pendant la visite : rouvrir un appel le relit sans rien retélécharger.
 * Clé : l'adresse sans sa signature (qui change à chaque affichage).
 */
const loaded = new Map<string, string>();
const loading = new Map<string, Promise<string>>();
function fetchWhole(src: string, onProgress: (p: number) => void): Promise<string> {
  const key = src.split("?")[0];
  const done = loaded.get(key); if (done) return Promise.resolve(done);
  const wait = loading.get(key); if (wait) return wait;
  const job = (async () => {
    const r = await fetch(src);
    if (!r.ok || !r.body) throw new Error(String(r.status));
    const total = Number(r.headers.get("content-length") || r.headers.get("x-audio-length") || 0);
    const reader = r.body.getReader(); const parts: Uint8Array[] = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (total) onProgress(Math.min(0.99, got / total)); }
    const url = URL.createObjectURL(new Blob(parts as BlobPart[], { type: r.headers.get("content-type") || "audio/mpeg" }));
    loaded.set(key, url);
    return url;
  })();
  loading.set(key, job);
  job.finally(() => loading.delete(key)).catch(() => {});
  return job;
}

/**
 * Lecteur de l'enregistrement, directement dans Trustpipe : onde animée pendant l'écoute, clic pour avancer, vitesse.
 * Fluide partout (iPhone compris) : l'enregistrement est téléchargé une seule fois, en entier, dès l'ouverture de la fiche ;
 * ensuite la lecture et les sauts se font dans le navigateur, sans plus rien demander au serveur.
 * Si ce téléchargement échoue, le lecteur retombe sur la lecture classique ; en dernier recours, lien vers l'outil.
 */
export function ListenPlayer({ src, fallback, tool }: { src: string; fallback?: string | null; tool: string }) {
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(NaN);
  const [rate, setRate] = useState(1);
  const [url, setUrl] = useState<string | null>(() => loaded.get(src.split("?")[0]) || null);
  const [direct, setDirect] = useState(false); // repli : lecture classique par le relais
  const [progress, setProgress] = useState(0);
  const [wantPlay, setWantPlay] = useState(false);
  const ref = useRef<HTMLAudioElement>(null);
  const [bars] = useState(() => shape(src.split("?")[0]));
  useEffect(() => {
    if (url) return;
    let alive = true;
    fetchWhole(src, (p) => alive && setProgress(p)).then((u) => alive && setUrl(u)).catch(() => alive && setDirect(true));
    return () => { alive = false; };
  }, [src, url]);
  // Lecture demandée pendant le téléchargement : elle démarre dès que le fichier est là.
  useEffect(() => { const a = ref.current; if (wantPlay && a && (url || direct)) { setWantPlay(false); a.play().catch(() => {}); } }, [wantPlay, url, direct]);
  const audioSrc = url || (direct ? src : undefined);
  const ready = !!audioSrc;
  const retry = () => { setFailed(false); setT(0); setDirect(true); requestAnimationFrame(() => { const a = ref.current; if (a) { a.load(); a.play().catch(() => {}); } }); };
  const toggle = () => { const a = ref.current; if (!a) return; if (!ready) { setWantPlay((w) => !w); return; } if (a.paused) a.play().catch(() => { /* lecture refusée par le navigateur : l'utilisateur rappuie */ }); else a.pause(); };
  const seek = (e: React.MouseEvent<HTMLButtonElement>) => {
    const a = ref.current; if (!a || !ready || !Number.isFinite(a.duration)) return toggle();
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * a.duration;
    setT(a.currentTime);
    if (a.paused) a.play().catch(() => {});
  };
  const speed = () => { const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; setRate(next); if (ref.current) ref.current.playbackRate = next; };
  const done = Number.isFinite(dur) && dur > 0 ? t / dur : 0;
  if (failed) return (
    <div className="lp lp-err">
      <button type="button" className="btn primary" onClick={retry}>▶ Réessayer l&apos;écoute</button>
      <audio ref={ref} preload="none" src={src} onError={() => setFailed(true)} onPlay={() => { setFailed(false); setPlaying(true); }} />
      <span className="muted small">L&apos;enregistrement n&apos;a pas pu être lu.{fallback && <> En dernier recours : <a href={fallback} target="_blank" rel="noopener noreferrer">l&apos;ouvrir dans {tool}</a>.</>}</span>
    </div>
  );
  return (
    <div className={`lp${playing ? " playing" : ""}${!ready ? " lp-loading" : ""}`}>
      <audio ref={ref} preload="auto" src={audioSrc} onError={() => { if (url && !direct) { setUrl(null); setDirect(true); } else setFailed(true); }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { setDur(e.currentTarget.duration); e.currentTarget.playbackRate = rate; }} onDurationChange={(e) => setDur(e.currentTarget.duration)} />
      <button type="button" className="lp-btn" onClick={toggle} aria-label={playing ? "Mettre en pause" : "Écouter l'appel"}>{playing ? "❚❚" : !ready && wantPlay ? <span className="lp-spin" aria-hidden="true" /> : "▶"}</button>
      <button type="button" className="lp-wave" onClick={seek} aria-label="Avancer dans l'enregistrement" style={!ready ? { ["--load" as string]: `${Math.round(progress * 100)}%` } : undefined}>
        {bars.map((h, i) => <i key={i} className={i / BARS < done ? "on" : ""} style={{ height: `${h}%`, ["--i" as string]: i }} />)}
      </button>
      <span className="lp-time">{ready ? `${mmss(t)} / ${mmss(dur)}` : progress > 0 ? `Chargement ${Math.round(progress * 100)} %` : "Chargement…"}</span>
      <button type="button" className="lp-speed" onClick={speed} aria-label="Vitesse de lecture">×{rate}</button>
    </div>
  );
}
