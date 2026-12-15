"use client";
import { useEffect, useState } from "react";
import { OPTOUT_COOKIE } from "@/lib/audience";

/** Bouton pour refuser (ou accepter de nouveau) la mesure d'audience sur ce navigateur. */
export function AudienceOptOut({ labelOff = "Ne plus mesurer mes visites", labelOn = "Mes visites ne sont pas mesurées : les mesurer de nouveau" }: { labelOff?: string; labelOn?: string }) {
  const [out, setOut] = useState<boolean | null>(null);
  useEffect(() => { setOut(document.cookie.includes(`${OPTOUT_COOKIE}=1`)); }, []);
  if (out === null) return null;
  const toggle = async () => { await fetch("/api/visit", { method: out ? "PATCH" : "DELETE" }).catch(() => {}); setOut(!out); };
  return <button type="button" className="btn sm" onClick={toggle}>{out ? labelOn : labelOff}</button>;
}
