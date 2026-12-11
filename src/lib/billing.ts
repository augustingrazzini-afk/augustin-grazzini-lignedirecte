import type { Organization } from "@prisma/client";

/** Formules. Prix par utilisateur (commercial suivi) et par mois. */
export const PLANS = {
  trial: { name: "Sans formule", maxClients: 3, price: 0, perSeat: false },
  solo: { name: "Solo", maxClients: 3, price: 24.99, perSeat: false },
  solo_plus: { name: "Solo Illimité", maxClients: Infinity, price: 34.99, perSeat: false },
  starter: { name: "Découverte", maxClients: Infinity, price: 24.99, perSeat: true },
  agency: { name: "Essentiel", maxClients: Infinity, price: 49.99, perSeat: true },
  premium: { name: "Premium", maxClients: Infinity, price: 94.99, perSeat: true },
} as const;
/**
 * Formules proposées à la souscription, par utilisateur (chaque commercial suivi) et par mois : Découverte (24,99 € HT,
 * sans IA), Essentiel (49,99 € HT, recommandée) et Premium (94,99 € HT, tout inclus).
 * Solo et Solo Illimité restent reconnues pour les abonnements déjà souscrits, mais ne sont plus proposées.
 */
export const PAID_PLANS = ["starter", "agency", "premium"] as const;
/**
 * Rythmes de paiement : au mois, au trimestre (environ 10 % de moins) ou à l'année (2 mois offerts).
 * `PLAN_PRICES` donne le montant HT prélevé à chaque échéance, par utilisateur.
 */
export const PERIODS = { month: { label: "Mensuel", months: 1, each: "par mois", note: "" }, quarter: { label: "Trimestriel", months: 3, each: "par trimestre", note: "environ 10 % de moins" }, year: { label: "Annuel", months: 12, each: "par an", note: "2 mois offerts" } } as const;
export type Period = keyof typeof PERIODS;
export const PERIOD_IDS = ["month", "quarter", "year"] as const;
export const PLAN_PRICES: Record<"starter" | "agency" | "premium", Record<Period, number>> = {
  starter: { month: 24.99, quarter: 67.99, year: 249.99 },
  agency: { month: 49.99, quarter: 134.99, year: 499.99 },
  premium: { month: 94.99, quarter: 255.99, year: 949.99 },
};
/** Prix ramené au mois, pour comparer les rythmes (arrondi au centime). */
export const perMonth = (plan: "starter" | "agency" | "premium", period: Period) => Math.round((PLAN_PRICES[plan][period] / PERIODS[period].months) * 100) / 100;
export const isPeriod = (v: unknown): v is Period => v === "month" || v === "quarter" || v === "year";
/** Contenu de chaque formule (site, souscription, abonnement). `no` : ce qui manque, affiché barré. */
export const PLAN_FEATURES: Record<"starter" | "agency" | "premium", { tag: string; yes: string[]; no: string[] }> = {
  starter: { tag: "Sans IA", yes: ["Autant de commerciaux que vous voulez", "Appels de vos commerciaux en direct", "Classement des commerciaux"], no: ["Résumé et analyse IA des appels", "Objections et relances automatiques", "Assistant IA"] },
  agency: { tag: "Recommandé", yes: ["Autant de commerciaux que vous voulez", "Appels en direct et classement", "Transcription de chaque appel", "Résumé et analyse IA de chaque appel", "Objections et relances automatiques", "Assistant IA sur toute l'équipe"], no: ["Écoute des enregistrements", "Connecteur Claude", "Briefs et débriefs de rendez-vous"] },
  premium: { tag: "Tout inclus", yes: ["Autant de commerciaux que vous voulez", "Tout Essentiel", "Écoute de chaque appel", "Connecteur Claude", "Briefs pré-rendez-vous et débriefs de visio", "Transcription automatique des enregistrements"], no: [] },
};
/** Plus de plafond par formule : chaque formule se paie par utilisateur (voir maxClients). */
export const PLAN_CAP: Record<string, number> = { starter: Infinity, agency: Infinity, premium: Infinity };
/** Ce que Premium ajoute à Essentiel (affiché sur le site, la souscription et l'abonnement). */
export const PREMIUM_EXTRAS = ["Écoute de chaque appel", "Briefs pré-rendez-vous et débriefs de visio", "Transcription automatique des appels enregistrés", "Connecteur Claude"] as const;
/**
 * Fonctions Premium (briefs, débriefs, transcription par Trustpipe, connecteur Claude) :
 * réservées à Premium (et aux anciennes formules). Essai de 7 jours avec carte enregistrée : l'espace choisit sa formule avant d'entrer, le premier prélèvement a lieu au bout de 7 jours.
 */
export const hasPremium = (org: { plan: string }) => org.plan !== "agency" && org.plan !== "starter";
/** Analyse IA des appels (résumés, objections, relances automatiques) et assistant IA : tout sauf Découverte. */
export const hasAi = (org: { plan: string }) => org.plan !== "starter";
/** Formules sans IA avancée ou sans IA du tout, pour filtrer les traitements automatiques. */
export const NO_PREMIUM_PLANS = ["agency", "starter"];
export type PaidPlan = (typeof PAID_PLANS)[number];
/** Nombre de commerciaux autorisés : 1 pour les formules Solo, le nombre payé pour la formule Équipe. */
export const seatLimit = (org: { plan: string; seats: number }) => (org.plan === "agency" ? Math.max(1, org.seats) : 1);
export type PlanId = keyof typeof PLANS;

/** Prix affiché à la française : 24,99 ou 50. */
export const euros = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

/** Essai de 7 jours : la carte est enregistrée à la souscription, le premier prélèvement a lieu à la fin de l'essai. */
export const TRIAL_DAYS = 7;

/** L'espace est utilisable (essai en cours ou abonnement actif). Sinon : lecture seule. */
export function isActive(org: Pick<Organization, "subscriptionStatus" | "trialEndsAt">): boolean {
  if (org.subscriptionStatus === "active" || org.subscriptionStatus === "past_due") return true;
  return org.subscriptionStatus === "trialing" && org.trialEndsAt > new Date();
}

/**
 * Nombre de commerciaux suivis autorisés : le nombre d'utilisateurs payés dans l'abonnement Stripe (quantité).
 * Accès offert ou activé à la main : sans limite.
 */
export function maxClients(org: Pick<Organization, "plan" | "seats"> & { stripeSubscriptionId?: string | null }): number {
  if (org.plan in PLAN_CAP) return org.stripeSubscriptionId?.startsWith("sub_") ? Math.max(1, org.seats) : Infinity;
  return (PLANS[org.plan as PlanId] ?? PLANS.trial).maxClients;
}

/**
 * Bouton « Connecter Claude en 1 clic » : uniquement pour un espace dont la formule Premium est payée
 * (essai avec carte compris). Démo, autre formule ou abonnement arrêté : le bouton n'existe pas.
 */
export function claudeAllowed(org: Pick<Organization, "id" | "plan" | "subscriptionStatus" | "trialEndsAt"> | null | undefined): boolean {
  return !!org && org.id !== "demo_trustpipe" && org.plan === "premium" && isActive(org);
}
