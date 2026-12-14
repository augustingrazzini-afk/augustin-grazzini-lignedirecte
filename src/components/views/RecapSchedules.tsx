import { db } from "@/lib/db";
import { ActionForm } from "../client/ActionForm";
import { MiniAction } from "../client/MiniAction";
import { createRecapSchedule, deleteRecapSchedule, sendRecapScheduleNow, toggleRecapSchedule } from "@/app/actions";
import { FREQ_LABEL, RECAP_STATS, WEEKDAYS } from "@/lib/recap";

const statLabel = (id: string) => RECAP_STATS.find((x) => x.id === id)?.label.toLowerCase() || id;
const DEFAULT_ON = ["calls", "connected", "meetings", "rdv"];

/** Récaps programmés : envoyer au client, par email, les chiffres choisis, des appelants et des listes choisis. */
export async function RecapSchedules({ clientId, clientName }: { clientId: string; clientName: string }) {
  const [list, repsRaw, listsRaw] = await Promise.all([
    db.recapSchedule.findMany({ where: { clientId }, orderBy: { createdAt: "asc" } }),
    db.call.findMany({ where: { clientId, kind: "call", repName: { not: "" } }, distinct: ["repName"], select: { repName: true }, take: 100 }),
    db.call.findMany({ where: { clientId, kind: "call", listName: { not: "" } }, distinct: ["listName"], select: { listName: true }, take: 200 }),
  ]);
  const reps = repsRaw.map((r) => r.repName).sort((a, b) => a.localeCompare(b, "fr"));
  const lists = listsRaw.map((r) => r.listName).sort((a, b) => a.localeCompare(b, "fr"));
  const when = (s: (typeof list)[number]) => s.frequency === "weekly" ? `chaque ${WEEKDAYS[s.weekday]}` : s.frequency === "monthly" ? "le 1er du mois" : "chaque matin";
  return (
    <div className="card recap-schedules">
      <h2>Récaps programmés</h2>
      <p className="sub">Envoyez automatiquement à {clientName} (ou à qui vous voulez) un récap par email : vous choisissez les chiffres, les appelants et les listes. Envoi vers 7h, le matin.</p>
      {list.length > 0 && <div className="list" style={{ marginBottom: 14 }}>{list.map((s) => (
        <div key={s.id} className="item" style={{ gridTemplateColumns: "minmax(0,1fr)", gap: 8, opacity: s.active ? 1 : 0.6 }}>
          <span className="who">{s.emails}<span className="small muted"> · {FREQ_LABEL[s.frequency] || s.frequency} ({when(s)}){s.active ? "" : " · en pause"}</span></span>
          <span className="small muted">
            {(s.stats.length ? s.stats : RECAP_STATS.map((x) => x.id)).map(statLabel).join(", ")}
            {" · "}{s.reps.length ? `appelants : ${s.reps.join(", ")}` : "tous les appelants"}
            {" · "}{s.lists.length ? `listes : ${s.lists.join(", ")}` : "toutes les listes"}
            {s.lastSentAt ? ` · dernier envoi le ${s.lastSentAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}` : ""}
          </span>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <MiniAction action={sendRecapScheduleNow} id={s.id} label="Envoyer un essai maintenant" />
            <MiniAction action={toggleRecapSchedule} id={s.id} label={s.active ? "Mettre en pause" : "Réactiver"} />
            <MiniAction action={deleteRecapSchedule} id={s.id} label="Supprimer" confirm="Supprimer ce récap programmé ?" danger />
          </span>
        </div>))}</div>}
      <details open={!list.length}>
        <summary><b>{list.length ? "Programmer un autre récap" : "Programmer un récap"}</b></summary>
        <ActionForm action={createRecapSchedule} submit="Programmer le récap" hidden={{ clientId }}>
          <label className="full">Envoyer à <span className="muted small">(une ou plusieurs adresses, séparées par des virgules)</span><input className="input" name="emails" placeholder="client@entreprise.fr, associe@entreprise.fr" required /></label>
          <label>Quand
            <select className="input" name="frequency" defaultValue="weekly">
              <option value="daily">Chaque jour (les appels de la veille)</option>
              <option value="weekly">Chaque semaine (les 7 derniers jours)</option>
              <option value="monthly">Chaque mois, le 1er (le mois écoulé)</option>
            </select>
          </label>
          <label>Jour, si chaque semaine
            <select className="input" name="weekday" defaultValue="0">{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d[0].toUpperCase() + d.slice(1)}</option>)}</select>
          </label>
          <div className="full pick-groups" style={{ maxHeight: "none" }}>
            <fieldset><legend>Chiffres à envoyer</legend>{RECAP_STATS.map((x) => (
              <label key={x.id}><input type="checkbox" name="stats" value={x.id} defaultChecked={DEFAULT_ON.includes(x.id)} /><span>{x.label}</span></label>))}</fieldset>
            <fieldset><legend>Appelants <small>(rien de coché = tous)</small></legend>{reps.length ? reps.map((r) => (
              <label key={r}><input type="checkbox" name="reps" value={r} /><span>{r}</span></label>)) : <span className="small muted">Aucun appel pour l&apos;instant : le récap prendra tous les appelants.</span>}</fieldset>
            <fieldset><legend>Listes <small>(rien de coché = toutes)</small></legend>{lists.length ? lists.map((l) => (
              <label key={l}><input type="checkbox" name="lists" value={l} /><span>{l}</span></label>)) : <span className="small muted">Aucune liste repérée pour l&apos;instant : le récap prendra toutes les listes.</span>}</fieldset>
          </div>
        </ActionForm>
      </details>
    </div>
  );
}
