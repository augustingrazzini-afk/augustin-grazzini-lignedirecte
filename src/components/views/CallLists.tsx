import { db } from "@/lib/db";
import { nb } from "@/lib/format";
import { ActionForm } from "../client/ActionForm";
import { sendCallListAction } from "@/app/actions";

/**
 * Listes à appeler envoyées à un commercial. Côté entreprise : envoyer un fichier, voir l'historique.
 * Côté commercial : les listes reçues, à télécharger (déjà dans son outil quand c'est possible).
 */
export async function CallLists({ clientId, repName, canSend }: { clientId: string; repName: string; canSend: boolean }) {
  const lists = await db.callList.findMany({ where: { clientId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, name: true, count: true, deliveredVia: true, deliveryNote: true, createdAt: true } });
  if (!canSend && !lists.length) return null;
  return (
    <div className="card call-lists">
      <h2>{canSend ? "Envoyer une liste à appeler" : "Listes à appeler reçues"}</h2>
      <p className="sub">{canSend
        ? <>Déposez un fichier de prospects (CSV : Prénom, Nom, Entreprise, Téléphone, Email…). Trustpipe la crée directement dans l&apos;outil de {repName} quand c&apos;est possible, sinon la lui envoie par email, prête à importer. Ses appels de cette liste vous reviennent automatiquement.</>
        : <>Les listes que l&apos;entreprise vous a envoyées. Vos appels de ces listes lui remontent automatiquement : rien à régler.</>}</p>
      {canSend && <ActionForm action={sendCallListAction} submit="Envoyer" hidden={{ clientId }}>
        <label className="full">Fichiers <span className="muted small">(un ou plusieurs CSV : chaque fichier devient une liste, à son nom)</span><input className="input" type="file" name="file" accept=".csv,text/csv" multiple required /></label>
        <label className="full">Nom de la liste <span className="muted small">(facultatif, pour un seul fichier)</span><input className="input" name="name" placeholder="Ex. : Inoopa – Courtiers – décembre" /></label>
      </ActionForm>}
      {lists.length > 0 && <div className="list" style={{ marginTop: canSend ? 14 : 0 }}>{lists.map((l) => (
        <div key={l.id} className="item" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
          <span className="who">{l.name}<span className="small muted"> · {nb(l.count, "prospect")} · {l.createdAt.toLocaleDateString("fr-FR")}{l.deliveryNote ? ` · ${l.deliveryNote}` : ""}</span></span>
          <a className="btn sm" href={`/api/call-lists/${l.id}`}>Télécharger</a>
        </div>))}</div>}
    </div>
  );
}

/** Page Commerciaux : envoyer une ou plusieurs listes à plusieurs commerciaux d'un coup. */
export function SendListsToTeam({ reps }: { reps: { id: string; name: string }[] }) {
  if (!reps.length) return null;
  return (
    <details className="card mt call-lists-team">
      <summary><b>Envoyer des listes à appeler</b> <span className="muted small">· un ou plusieurs fichiers, à un ou plusieurs commerciaux</span></summary>
      <p className="sub" style={{ marginTop: 8 }}>Chaque fichier devient une liste, au nom du fichier. Chaque commercial coché les reçoit toutes : créées dans son outil quand c&apos;est possible, sinon par email, prêtes à importer. Leurs appels de ces listes vous reviennent automatiquement.</p>
      <ActionForm action={sendCallListAction} submit="Envoyer les listes">
        <label className="full">Fichiers<input className="input" type="file" name="file" accept=".csv,text/csv" multiple required /></label>
        <div className="full pick-groups" style={{ maxHeight: 240 }}><fieldset><legend>À qui</legend>{reps.map((r) => (
          <label key={r.id}><input type="checkbox" name="clientId" value={r.id} /><span>{r.name}</span></label>))}</fieldset></div>
      </ActionForm>
    </details>
  );
}
