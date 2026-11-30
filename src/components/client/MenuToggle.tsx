"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Téléphone : bouton qui fait entrer et sortir le menu (le même que sur ordinateur) depuis la gauche.
 * Il se referme tout seul quand on change de page, quand on touche le voile ou avec Échap.
 */
export function MenuToggle({ badge }: { badge?: number }) {
  const [open, setOpen] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const path = usePathname(), qs = useSearchParams().toString();
  useEffect(() => { setOpen(false); }, [path, qs]);
  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", open);
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); document.documentElement.classList.remove("menu-open"); };
  }, [open]);
  return (
    <>
      <button type="button" className="menu-btn" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={open ? "menu-ic x" : "menu-ic"} aria-hidden="true"><i /><i /><i /></span>
        {!open && !!badge && <em className="menu-badge">{badge > 99 ? "99+" : badge}</em>}
      </button>
      {/* Le voile est posé hors de l'en-tête (sinon il passerait au-dessus du menu). */}
      {ready && createPortal(<button type="button" className="menu-veil" aria-label="Fermer le menu" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} />, document.body)}
    </>
  );
}
