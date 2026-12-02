import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { usableLink } from "@/lib/access-link";
import { PLANS, type PlanId } from "@/lib/billing";
import { SignupForm } from "@/components/client/SignupForm";
import { AuthCard } from "@/components/AuthCard";

export const metadata = { title: "Votre accès offert", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Lien d'accès offert (un par client) : le client crée son compte, confirme son email, nomme son entreprise
 * et arrive sur son Pilotage, vide, prêt à inviter ses commerciaux. Aucun paiement.
 */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const link = await usableLink(code);
  if (!link) return (
    <AuthCard title="Lien plus valable" subtitle="Ce lien d'accès a déjà servi ou a été désactivé.">
      <p className="muted">Demandez un nouveau lien à la personne qui vous l&apos;a envoyé, ou <Link href="/inscription">créez un compte</Link>.</p>
    </AuthCard>
  );
  const me = await currentUser();
  if (me && me.id !== "demo_user") {
    if (!me.memberships.length) redirect(`/onboarding?offert=${code}`);
    return (
      <AuthCard title="Vous avez déjà un espace" subtitle="Ce lien sert à créer un nouvel espace Trustpipe.">
        <p className="muted">Vous êtes connecté avec un compte qui a déjà son espace. Pour utiliser ce lien, déconnectez-vous puis rouvrez-le, ou <Link href="/app">allez sur votre espace</Link>.</p>
      </AuthCard>
    );
  }
  const plan = PLANS[link.plan as PlanId]?.name || "Premium";
  return (
    <AuthCard title="Votre accès Trustpipe" subtitle={`Formule ${plan} offerte${link.label ? ` pour ${link.label}` : ""} : aucune carte bancaire.`}
      footer={<>Déjà un compte ? <Link href={`/login?next=${encodeURIComponent(`/onboarding?offert=${code}`)}`}><b>Se connecter</b></Link></>}>
      <ol className="muted small" style={{ margin: "0 0 16px", paddingLeft: 18, lineHeight: 1.7 }}>
        <li>Créez votre compte et confirmez votre email</li>
        <li>Donnez le nom de votre entreprise</li>
        <li>Vous arrivez sur votre Pilotage : invitez vos commerciaux, chacun reçoit son lien</li>
      </ol>
      <SignupForm offert={code} />
    </AuthCard>
  );
}
