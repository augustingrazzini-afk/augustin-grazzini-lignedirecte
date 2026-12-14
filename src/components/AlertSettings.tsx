import { saveAlerts } from "@/app/actions";
import { ActionForm } from "./client/ActionForm";

/** Réglages des alertes de relance : récap du matin (pour soi) et canal Slack (pour l'espace). */
export function AlertSettings({ digest, slack, clientId, canSlack, recap }: { digest: boolean; slack: string | null; clientId?: string | null; canSlack: boolean; recap?: string | null }) {
  return (
    <div className="card"><h2>Alertes de relance</h2><p className="sub">Chaque matin de semaine vers 7 h 45 : les relances du jour et celles en retard.</p>
      <ActionForm action={saveAlerts} submit="Enregistrer" hidden={clientId ? { clientId } : undefined}>
        <label className="full row" style={{ flexDirection: "row", alignItems: "center", gap: 10, color: "var(--ink)", fontSize: 14 }}><input type="checkbox" name="digest" defaultChecked={digest} style={{ width: 18, height: 18, accentColor: "var(--blue)" }} />Recevoir le récap par email</label>
        {canSlack && <label className="full">Lien Slack (webhook entrant, facultatif)<input className="input" name="slack" defaultValue={slack || ""} placeholder="https://hooks.slack.com/services/…" />
          <span className="small" style={{ color: "var(--dim)" }}>Slack › Applications › Webhooks entrants › choisir un canal. Le récap y sera aussi publié.</span></label>}
        {recap !== undefined && recap !== null && <label className="full">Récap des appels chaque matin, envoyé à<input className="input" name="recap" defaultValue={recap} placeholder="vous@entreprise.fr, associe@entreprise.fr" />
          <span className="small" style={{ color: "var(--dim)" }}>Une ou plusieurs adresses, séparées par des virgules (10 au plus). Chaque matin vers 7 h : les appels de la veille, appelant par appelant, et les rendez-vous pris. Laissez vide pour ne rien recevoir.</span></label>}
      </ActionForm>
    </div>
  );
}
