import { test } from "node:test";
import assert from "node:assert/strict";
const { claudeAllowed } = await import("../src/lib/billing");

// Le bouton « Connecter Claude en 1 clic » n'existe que pour une formule Premium payée.
const demain = new Date(Date.now() + 864e5), hier = new Date(Date.now() - 864e5);
const org = (o: Partial<{ id: string; plan: string; subscriptionStatus: string; trialEndsAt: Date }>) => ({ id: "org1", plan: "premium", subscriptionStatus: "active", trialEndsAt: hier, ...o });

test("bouton Claude : Premium payé ou en essai avec carte", () => {
  assert.equal(claudeAllowed(org({})), true);
  assert.equal(claudeAllowed(org({ subscriptionStatus: "trialing", trialEndsAt: demain })), true);
});

test("bouton Claude : absent pour les autres formules, un abonnement arrêté ou la démo", () => {
  assert.equal(claudeAllowed(org({ plan: "agency" })), false);
  assert.equal(claudeAllowed(org({ plan: "starter" })), false);
  assert.equal(claudeAllowed(org({ plan: "trial", subscriptionStatus: "trialing", trialEndsAt: demain })), false);
  assert.equal(claudeAllowed(org({ subscriptionStatus: "canceled" })), false);
  assert.equal(claudeAllowed(org({ subscriptionStatus: "trialing", trialEndsAt: hier })), false);
  assert.equal(claudeAllowed(org({ id: "demo_trustpipe" })), false);
  assert.equal(claudeAllowed(null), false);
});
