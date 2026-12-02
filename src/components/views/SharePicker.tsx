import { ActionForm } from "../client/ActionForm";
import { setShareLists } from "@/app/actions";
import { integrationLists } from "@/lib/sync";
import { shareScopeOf } from "@/lib/ingest";
import { db } from "@/lib/db";

/**
 * Commercial qui a branché son propre outil : il coche les listes (ou un espace entier) que l'entreprise verra.
 * Ses autres listes (ses autres clients, par exemple) ne remontent jamais. Tant que rien n'est coché, rien ne remonte.
 */
export async function SharePicker({ integrationId, orgName, mine }: { integrationId: string; orgName: string; mine: boolean }) {
  const integ = await db.integration.findUnique({ where: { id: integrationId }, select: { settings: true } });
  const share = shareScopeOf(integ?.settings);
  const lists = await integrationLists(integrationId);
  if (lists === null) return null; // outil sans listes : tout ce qu'il branche remonte
  const low = (x: string) => x.trim().toLowerCase();
  const pickedL = new Set((share?.lists || []).map(low)), pickedW = new Set((share?.workspaces || []).map(low));
  // Listes connues (outil + déjà choisies, même si elles ont disparu de l'outil), rangées par espace.
  const all = new Map<string, { name: string; group: string }>();
  for (const l of lists) all.set(low(l.name), { name: l.name, group: l.group || "" });
  for (const n of share?.lists || []) if (!all.has(low(n))) all.set(low(n), { name: n, group: "" });
  const groups = new Map<string, string[]>();
  for (const l of [...all.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"))) groups.set(l.group, [...(groups.get(l.group) || []), l.name]);
  const spaces = [...new Set([...lists.map((l) => l.group).filter(Boolean) as string[], ...(share?.workspaces || [])])];
  return (
    <div className={`share-pick${share ? "" : " todo"}`}>
      <b>{share ? `Ce que ${orgName} voit` : `À faire : choisissez ce que ${orgName} verra`}</b>
      <p className="muted small" style={{ margin: "4px 0 10px" }}>{mine
        ? <>Cochez seulement les listes de votre travail pour {orgName}. Vos autres listes (vos autres clients, par exemple) ne remontent jamais.{share ? "" : " Tant que rien n'est coché, aucun appel ne remonte."}</>
        : <>Le commercial choisit lui-même les listes de son outil qui remontent ici ; vous pouvez aussi les cocher pour lui.</>}</p>
      {!lists.length && !share ? <p className="muted small">Impossible de lire les listes de l&apos;outil pour l&apos;instant : réessayez dans une minute.</p> : (
        <ActionForm action={setShareLists} submit={share ? "Mettre à jour" : `Partager ces listes avec ${orgName}`} hidden={{ integrationId }}>
          <div className="full pick-groups">
            {spaces.length > 1 && <fieldset><legend>Espaces entiers (toutes leurs listes, même futures)</legend>{spaces.map((w) => (
              <label key={"w" + w}><input type="checkbox" name="workspace" value={w} defaultChecked={pickedW.has(low(w))} /><span><b>Tout l&apos;espace {w}</b></span></label>))}</fieldset>}
            {[...groups.entries()].map(([g, ns]) => (
              <fieldset key={g}><legend>{g || "Listes"}</legend>{ns.map((n) => (
                <label key={n}><input type="checkbox" name="list" value={n} defaultChecked={pickedL.has(low(n))} /><span>{n}</span></label>))}</fieldset>))}
          </div>
        </ActionForm>
      )}
    </div>
  );
}
