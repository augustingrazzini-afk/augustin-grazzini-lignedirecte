import { NextResponse } from "next/server";
import { apiScope } from "@/lib/access";
import { db } from "@/lib/db";
import { jsonError, sameOrigin } from "@/lib/api";
import { ensureWebhook, portalSession, priceFor, stripe, stripeEnabled } from "@/lib/stripe";
import { TRIAL_DAYS } from "@/lib/billing";

/** POST form : action=checkout (plan=solo|agency) ou action=portal. Réservé au propriétaire de l'espace. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return jsonError("Origine refusée", 403);
  const scope = await apiScope(req);
  if (!scope || scope.kind !== "org" || scope.role !== "owner") return jsonError("Réservé au propriétaire de l'espace", 403);
  if (!stripeEnabled()) return jsonError("Le paiement n'est pas encore configuré.", 503);
  const form = await req.formData();
  const org = await db.organization.findUniqueOrThrow({ where: { id: scope.orgId } });
  const app = process.env.APP_URL || new URL(req.url).origin;
  const user = await db.user.findUniqueOrThrow({ where: { id: scope.userId } });

  if (form.get("action") === "portal") {
    if (!org.stripeCustomerId) return NextResponse.redirect(new URL("/app/billing", app), 303);
    const p = await portalSession(org.stripeCustomerId, `${app}/app/billing`);
    return NextResponse.redirect(p.url, 303);
  }
  // Résiliation (à la fin de la période payée ou de l'essai, sans autre prélèvement) et annulation de la résiliation.
  const action = form.get("action");
  if (action === "cancel" || action === "resume") {
    if (!org.stripeSubscriptionId?.startsWith("sub_")) return NextResponse.redirect(new URL("/app/billing", app), 303);
    try {
      await stripe().subscriptions.update(org.stripeSubscriptionId, { cancel_at_period_end: action === "cancel" });
    } catch (e) {
      console.error("stripe résiliation", e);
      return NextResponse.redirect(new URL("/app/billing?err=1", app), 303);
    }
    return NextResponse.redirect(new URL(`/app/billing?${action === "cancel" ? "cancelled" : "resumed"}=1`, app), 303);
  }
  // Les 3 formules proposées (une valeur inconnue retombe sur Essentiel, jamais sur une ancienne formule).
  const asked = String(form.get("plan") || "");
  const plan = asked === "starter" || asked === "premium" ? asked : "agency";
  let price: string;
  try {
    price = await priceFor(plan);
    await ensureWebhook(app).catch((e) => console.error("webhook stripe", e));
  } catch (e) {
    console.error("stripe prix", e);
    return NextResponse.redirect(new URL(org.stripeSubscriptionId ? "/app/billing?erreur=1" : "/paiement?erreur=1", app), 303);
  }
  // Premier abonnement d'un espace : l'essai gratuit démarre ici, carte enregistrée mais non débitée pendant l'essai.
  // Premier abonnement : 7 jours d'essai, carte enregistrée mais non débitée pendant l'essai (comme les liens de paiement).
  const trialDays = !org.stripeSubscriptionId ? TRIAL_DAYS : 0;
  const startTrial = trialDays > 0;
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    // Prix par utilisateur : le client indique combien de commerciaux il suit (modifiable ensuite).
    line_items: [{ price, quantity: Math.max(1, await db.client.count({ where: { orgId: org.id, archivedAt: null } })), adjustable_quantity: { enabled: true, minimum: 1, maximum: 500 } }],
    payment_method_collection: "always",
    ...(startTrial ? { subscription_data: { trial_period_days: trialDays, trial_settings: { end_behavior: { missing_payment_method: "cancel" } }, metadata: { plan } } } : { subscription_data: { metadata: { plan } } }),
    metadata: { plan },
    client_reference_id: org.id,
    ...(org.stripeCustomerId ? { customer: org.stripeCustomerId } : { customer_email: user.email }),
    allow_promotion_codes: true,
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    success_url: startTrial || !org.stripeSubscriptionId ? `${app}/paiement/retour?session_id={CHECKOUT_SESSION_ID}` : `${app}/app/billing?ok=1`,
    cancel_url: org.stripeSubscriptionId ? `${app}/app/billing` : `${app}/paiement`,
  });
  return NextResponse.redirect(session.url!, 303);
}
