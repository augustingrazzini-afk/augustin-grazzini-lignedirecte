"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { OPTOUT_COOKIE, isMeasured } from "@/lib/audience";

/** Mesure d'audience : chaque page vue du site public est envoyée au serveur (pas d'appli, pas de pages à jeton). */
export function AudienceBeacon() {
  const path = usePathname();
  useEffect(() => {
    try {
      if (!isMeasured(path) || document.cookie.includes(`${OPTOUT_COOKIE}=1`)) return;
      let sid = sessionStorage.getItem("tp-sid");
      if (!sid) { sid = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem("tp-sid", sid); }
      // Ancien compteur (page × jour) : une fois par page et par onglet.
      const once = !sessionStorage.getItem(`tp-v:${path}`);
      const first = !sessionStorage.getItem("tp-v");
      sessionStorage.setItem(`tp-v:${path}`, "1"); sessionStorage.setItem("tp-v", "1");
      const q = new URLSearchParams(location.search);
      const body = JSON.stringify({ p: path, r: document.referrer, s: sid, once, first,
        u: q.get("utm_source") || "", m: q.get("utm_medium") || "", c: q.get("utm_campaign") || "" });
      if (!navigator.sendBeacon?.("/api/visit", new Blob([body], { type: "application/json" })))
        fetch("/api/visit", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    } catch { /* mémoire du navigateur indisponible : page non mesurée */ }
  }, [path]);
  return null;
}
