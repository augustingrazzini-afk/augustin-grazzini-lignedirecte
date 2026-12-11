import Link from "next/link";
import { VisitBeacon } from "@/components/client/VisitBeacon";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { PLANS, euros } from "@/lib/billing";
import { cardRequired, paymentLink, stripeEnabled } from "@/lib/stripe";
import { logout } from "@/app/actions";
import { Logo } from "@/components/Logo";
import { PlanPicker } from "@/components/PlanPicker";

export const metadata = { title: "Choisir votre formule" };

/** Étape obligatoire avant l'app : choisir sa formule et payer sur Stripe. */
export default async function Page({ searchParams }: { searchParams: Promise<{ erreur?: string; paye?: string }> }) {
  const u = await requireUser();
  const m = u.memberships[0];
  if (!m) redirect(u.clientAccess[0] ? `/portal/${u.clientAccess[0].clientId}` : "/onboarding");
  const org = await db.organization.findUniqueOrThrow({ where: { id: m.orgId } });
  if (org.stripeSubscriptionId || !cardRequired()) redirect("/app");
  const sp = await searchParams;
  const err = sp.erreur;
  // Paiement par lien Stripe : la confirmation arrive par notification, quelques secondes après le retour ici.
  if (sp.paye) return (
    <div className="auth trial"><meta httpEquiv="refresh" content="3" />
      <div className="trial-box"><Logo size={26} /><h1>C&apos;est parti : 7 jours d&apos;essai</h1>
        <p className="muted">Votre carte est enregistrée, rien n&apos;est débité aujourd&apos;hui. Votre espace s&apos;ouvre, cette page s&apos;actualise toute seule. Si rien ne se passe d&apos;ici une minute, <Link href="/app">ouvrez votre espace</Link>.</p></div>
    </div>
  );
  return (
    <div className="auth trial">
      <div className="trial-box">
        <Logo size={26} />
        <VisitBeacon page="/paiement" />
        <h1>Choisissez votre formule</h1>
        <p className="muted"><b>7 jours d&apos;essai</b> : votre carte est enregistrée sur Stripe mais n&apos;est débitée qu&apos;au bout de 7 jours. Si vous résiliez avant, vous ne payez rien. Ensuite, paiement au mois <b>sans engagement</b>, ou moins cher au trimestre et à l&apos;année.</p>
        {err && <div className="banner err">Le paiement n&apos;a pas abouti. Réessayez ou choisissez une autre carte.</div>}
        {m.role !== "owner" ? (
          <div className="banner">Le propriétaire de l&apos;espace « {org.name} » doit choisir la formule. Revenez ensuite sur cette page.</div>
        ) : (
<div style={{ marginTop: 22 }}>
            <PlanPicker email={u.email} orgId={org.id} seats={await db.client.count({ where: { orgId: org.id, archivedAt: null } })} />
            <p className="muted small" style={{ marginTop: 14 }}>Prix par utilisateur (chaque commercial suivi). Sur la page de paiement, indiquez combien de commerciaux vous suivez ; vous en ajoutez ou en retirez quand vous voulez, et changez de formule à tout moment.</p>
          </div>
        )}
        <p className="muted small" style={{ marginTop: 18 }}>🔒 Paiement sécurisé par Stripe : nous ne voyons jamais votre numéro de carte. <Link href="/cgv">Conditions générales</Link></p>
        <form action={logout}><button className="as-reset" type="submit">Se déconnecter</button></form>
      </div>
    </div>
  );
}
