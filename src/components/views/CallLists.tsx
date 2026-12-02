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
      {canSend && <ActionForm action={sendCallListAction} submit="Envoyer la liste" hidden={{ clientId }}>
        <label className="full">Fichier<input className="input" type="file" name="file" accept=".csv,text/csv" required /></label>
        <label className="full">Nom de la liste <span className="muted small">(facultatif : sinon le nom du fichier)</span><input className="input" name="name" placeholder="Ex. : Inoopa – Courtiers – décembre" /></label>
      </ActionForm>}
      {lists.length > 0 && <div className="list" style={{ marginTop: canSend ? 14 : 0 }}>{lists.map((l) => (
        <div key={l.id} className="item" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
          <span className="who">{l.name}<span className="small muted"> · {nb(l.count, "prospect")} · {l.createdAt.toLocaleDateString("fr-FR")}{l.deliveryNote ? ` · ${l.deliveryNote}` : ""}</span></span>
          <a className="btn sm" href={`/api/call-lists/${l.id}`}>Télécharger</a>
        </div>))}</div>}
    </div>
  );
}
