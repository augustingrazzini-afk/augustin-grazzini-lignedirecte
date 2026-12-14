// Pages partagées entre l'espace SDR (/app) et le portail client (/portal/[id]).
import { orgOf } from "@/lib/session";
import type { Scope } from "@/lib/access";
import { db } from "@/lib/db";
import Link from "next/link";
import { PLANS, claudeAllowed, euros, hasAi, hasPremium } from "@/lib/billing";
import { ClaudeLogo } from "./ClaudeLogo";
import { ClaudeButton } from "./ClaudeButton";
import { aiEnabled, type Brief, type CoachResult } from "@/lib/ai";
import { PageTop, Period } from "./Shell";
import { Calls } from "./views/Calls";
import { CallDetail } from "./views/CallDetail";
import { Relances } from "./views/Relances";
import { Sources } from "./views/Sources";
import { ChannelView } from "./views/Channels";
import { Contact } from "./views/Contact";
import { AlertSettings } from "./AlertSettings";
import { BriefPanel } from "./client/BriefPanel";
import { Assistant } from "./client/Assistant";
import { CopyButton } from "./client/CallActions";
import { pickDays } from "@/lib/period";

export { pickDays } from "@/lib/period";
const COACH_DAYS = [7, 30, 90] as const;
const clientOf = (s: Scope) => (s.kind === "client" ? s.clientId : null);

export function CallsPage({ scope, base, sp }: { scope: Scope; base: string; sp: Record<string, string | undefined> }) {
  const days = pickDays(sp.days);
  const keep = (d: number) => `${base}/calls?${new URLSearchParams({ days: String(d), ...(sp.q ? { q: sp.q } : {}), ...(sp.f ? { f: sp.f } : {}), ...(sp.obj ? { obj: sp.obj } : {}) })}`;
  return (
    <>
      <PageTop title="Appels" subtitle="Chaque conversation, résumée, transcrite et classée"><Period days={days} href={keep} /></PageTop>
      <Calls scope={scope} base={base} days={days} q={(sp.q || "").slice(0, 100)} f={sp.f || "conv"} obj={sp.obj || ""} n={sp.n} />
    </>
  );
}

export function CallPage({ scope, base, id }: { scope: Scope; base: string; id: string }) {
  return (<><PageTop title="Fiche appel" /><CallDetail scope={scope} base={base} id={id} /></>);
}


/** Encart « inclus en Premium » à la place d'une fonction IA avancée. */
async function premiumGate(scope: Scope, what: string, fromEssentiel = false): Promise<React.ReactNode | null> {
  const org = await orgOf(scope.orgId);
  if (!org || (fromEssentiel ? hasAi(org) : hasPremium(org))) return null;
  if (fromEssentiel) return (
    <div className="card" style={{ textAlign: "center", padding: "40px 24px" }}>
      <span className="pill win">Essentiel</span>
      <h2 style={{ margin: "14px 0 8px" }}>{what} est inclus à partir de la formule Essentiel</h2>
      <p className="muted" style={{ maxWidth: 560, margin: "0 auto 18px" }}>Résumé et analyse IA de chaque appel, objections, relances automatiques et assistant IA sur toute l&apos;équipe : {euros(PLANS.agency.price)} € HT par utilisateur et par mois.</p>
      {scope.kind === "org" ? <Link className="btn primary" href="/app/billing">Passer en Essentiel</Link> : <p className="muted small">Demandez à l&apos;entreprise qui vous a invité de changer de formule.</p>}
    </div>
  );
  return (
    <div className="card" style={{ textAlign: "center", padding: "40px 24px" }}>
      <span className="pill win">Premium</span>
      <h2 style={{ margin: "14px 0 8px" }}>{what} est inclus dans la formule Premium</h2>
      <p className="muted" style={{ maxWidth: 560, margin: "0 auto 18px" }}>Écoute des appels, connecteur Claude, briefs pré-rendez-vous, débriefs de visio et transcription automatique : {euros(PLANS.premium.price)} € HT par utilisateur et par mois.</p>
      {scope.kind === "org" ? <Link className="btn primary" href="/app/billing">Passer en Premium</Link> : <p className="muted small">Demandez à l&apos;entreprise qui vous a invité de passer en Premium.</p>}
    </div>
  );
}

export async function BriefPage({ scope, q }: { scope: Scope; q?: string }) {
  const gate = await premiumGate(scope, "Le brief pré-rendez-vous");
  if (gate) return (<><PageTop title="Brief pré-meeting" subtitle="Tapez un prospect : l'IA prépare votre rendez-vous" />{gate}</>);
  // Prêts, ou en cours de rédaction depuis moins de 4 minutes (au-delà : rédaction interrompue, on ne l'affiche pas).
  const history = await db.brief.findMany({ where: { orgId: scope.orgId, clientId: clientOf(scope) ?? undefined, ...(scope.kind === "client" ? { clientId: scope.clientId } : {}), OR: [{ status: "done" }, { status: "pending", createdAt: { gt: new Date(Date.now() - 4 * 60_000) } }] }, orderBy: { createdAt: "desc" }, take: 30 });
  return (
    <>
      <PageTop title="Brief pré-meeting" subtitle="Tapez un prospect : l'IA prépare votre rendez-vous" />
      <BriefPanel clientId={clientOf(scope)} aiReady={aiEnabled()} initialQuery={(q || "").slice(0, 120)}
        history={history.map((h) => ({ id: h.id, prospect: h.prospect, company: h.company, createdAt: h.createdAt.toISOString(), content: h.content as unknown as Brief, status: h.status }))} />
    </>
  );
}

/** Mise en avant du connecteur Claude, en tête des relances : c'est la façon la plus rapide de les traiter. */
export async function ClaudeConnect({ orgId, userId, quietWhenLinked = false }: { orgId: string; userId: string; quietWhenLinked?: boolean }) {
  const [org, linked] = await Promise.all([
    orgOf(orgId),
    db.mcpToken.count({ where: { orgId, userId, revokedAt: null, refreshExpiresAt: { gt: new Date() } } }),
  ]);
  const url = `${(process.env.APP_URL || "https://trustpipe.fr").replace(/\/$/, "")}/api/mcp`;
  // Le bouton n'existe que pour une formule Premium payée (essai avec carte compris). Sinon : rien du tout.
  const allowed = claudeAllowed(org);
  if (linked && allowed && quietWhenLinked) return null;
  if (linked && allowed) return (
    <div className="card claude-cta ok"><span className="claude-ic logo"><ClaudeLogo size={26} /></span>
      <div><b>Claude est connecté à vos relances.</b> <span className="muted">Demandez-lui : « Quelles relances sont en retard ? », « Reporte Paul Morel à jeudi », « Prépare ma journée ».</span></div>
      <a className="btn sm" href="https://claude.ai" target="_blank" rel="noreferrer">Ouvrir Claude</a></div>
  );
  return (
    <div className="card claude-cta"><span className="claude-ic logo"><ClaudeLogo size={26} /></span>
      <div className="claude-body">
        <h2>Traitez vos relances depuis Claude</h2>
        <p className="muted" style={{ margin: "4px 0 12px" }}>Branchez Trustpipe sur Claude en 1 minute : vous lui demandez « quelles relances aujourd&apos;hui ? », il les liste avec le contexte de chaque prospect, les reporte ou les clôture pour vous.</p>
        <>
          <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center", margin: "0 0 10px" }}>
            <ClaudeButton allowed={allowed} />
            <a className="btn" href="/claude" target="_blank" rel="noreferrer">Voir le guide</a>
          </div>
          {allowed ? <>
          <p className="muted small" style={{ margin: 0 }}>Claude s&apos;ouvre avec l&apos;adresse de Trustpipe déjà remplie : cliquez sur « Ajouter », puis connectez-vous à Trustpipe et autorisez l&apos;accès. Vous le coupez quand vous voulez dans Réglages.</p>
          <details style={{ marginTop: 8 }}><summary className="muted small" style={{ cursor: "pointer" }}>Le bouton ne s&apos;ouvre pas ? Faites-le à la main</summary>
            <p className="muted small" style={{ margin: "8px 0 6px" }}>Dans Claude : <b>Réglages › Connecteurs › Ajouter un connecteur personnalisé</b>, puis collez cette adresse :</p>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <input className="input" readOnly value={url} style={{ flex: "1 1 280px", minWidth: 0, fontFamily: "var(--f-mono)", fontSize: 13 }} />
              <CopyButton text={url} label="Copier l'adresse" />
            </div>
          </details>
          </> : <p className="muted small" style={{ margin: 0 }}>Le bouton s&apos;active avec la formule Premium.</p>}
        </>
      </div>
    </div>
  );
}

export async function RelancesPage({ scope, base }: { scope: Scope; base: string }) {
  let alerts: React.ReactNode = null;
  if (scope.kind === "client") {
    const [cm, client] = await Promise.all([db.clientMember.findFirst({ where: { clientId: scope.clientId, userId: scope.userId } }), db.client.findUnique({ where: { id: scope.clientId } })]);
    alerts = <AlertSettings digest={cm?.digest ?? false} slack={client?.slackWebhook ?? null} clientId={scope.clientId} canSlack={!!cm} recap={cm ? client?.recapEmails ?? "" : undefined} />;
  }
  const gate = await premiumGate(scope, "Le suivi des relances", true);
  if (gate) return (<><PageTop title="Relances" subtitle="Les rappels à faire, quand" />{gate}</>);
  return (<><PageTop title="Relances" subtitle="Les rappels à faire, quand" />{scope.kind === "org" && <ClaudeConnect orgId={scope.orgId} userId={scope.userId} />}<Relances scope={scope} base={base} />{alerts && <div className="mt">{alerts}</div>}</>);
}

export async function CoachPage({ scope }: { scope: Scope; base: string; sp: Record<string, string | undefined> }) {
  const isClient = scope.kind === "client";
  const gate = await premiumGate(scope, "L'assistant IA", true);
  return (
    <>
      <PageTop title="Assistant IA" subtitle={isClient ? "Posez vos questions sur votre prospection et préparez vos rendez-vous" : "Il a écouté les appels de tous vos commerciaux : performances, objections, prospects, rendez-vous"} />
      {gate || <Assistant clientId={clientOf(scope)} isClient={isClient} aiReady />}
    </>
  );
}

export function ChannelPage({ scope, base, sp, channel }: { scope: Scope; base: string; sp: Record<string, string | undefined>; channel: "email" | "linkedin" }) {
  const days = pickDays(sp.days);
  const path = channel === "email" ? "emails" : "linkedin";
  return (
    <>
      <PageTop title={channel === "email" ? "Cold email" : "LinkedIn"} subtitle={channel === "email" ? "Envois, réponses et rendez-vous de vos campagnes email" : "Invitations, réponses et rendez-vous sur LinkedIn"}><Period days={days} href={(d) => `${base}/${path}?days=${d}${sp.f ? `&f=${sp.f}` : ""}`} /></PageTop>
      <ChannelView scope={scope} base={base} days={days} channel={channel} filter={sp.f || "replies"} />
    </>
  );
}

export function ContactPage({ scope, base, contactKey }: { scope: Scope; base: string; contactKey: string }) {
  return (<><PageTop title="Fiche prospect" subtitle="Tout l'historique, tous canaux confondus" /><Contact scope={scope} base={base} contactKey={decodeURIComponent(contactKey).slice(0, 200)} /></>);
}

export function SourcesPage({ scope }: { scope: Scope }) {
  return (<><PageTop title="Sources" subtitle="Connectez vos outils, importez un CSV ou ajoutez un appel à la main" /><Sources scope={scope} /></>);
}
