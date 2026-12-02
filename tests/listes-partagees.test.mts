import { test, after } from "node:test";
import assert from "node:assert/strict";

// Un commercial branche son propre Minari dans l'espace d'un client : seules les listes qu'il choisit de partager
// remontent chez ce client ; ses autres clients ne remontent jamais, et rien ne remonte tant qu'il n'a pas choisi.
process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
const { db } = await import("../src/lib/db");
const { upsertCalls } = await import("../src/lib/ingest");
const orgs: string[] = [];
after(async () => { await db.organization.deleteMany({ where: { id: { in: orgs } } }); await db.$disconnect(); });

async function setup(share?: unknown) {
  const org = await db.organization.create({ data: { name: `share_${Date.now()}_${Math.random()}`, plan: "premium", subscriptionStatus: "active", trialEndsAt: new Date() } });
  orgs.push(org.id);
  const rep = await db.client.create({ data: { orgId: org.id, name: "Freelance" } });
  const integ = await db.integration.create({ data: { orgId: org.id, clientId: rep.id, provider: "minari", label: "Minari", credentials: "x", webhookToken: `w_${Math.random()}`, settings: share ? { share } : {} } });
  return { t: { orgId: org.id, provider: "minari", integrationId: integ.id, clientId: rep.id }, orgId: org.id };
}
const call = (id: string, listName: string, workspace?: string) => ({ externalId: id, startedAt: new Date(), durationSec: 60, status: "connected", connected: true, meetingBooked: false, listName, workspace });

test("rien ne remonte tant que le commercial n'a pas choisi ses listes", async () => {
  const { t, orgId } = await setup();
  await upsertCalls(t, [call("a", "NOVA Q4"), call("b", "Autre client")]);
  assert.equal(await db.call.count({ where: { orgId } }), 0);
});

test("seules les listes partagées remontent ; un espace entier compte aussi", async () => {
  const { t, orgId } = await setup({ lists: ["NOVA Q4"], workspaces: ["KBB"] });
  await upsertCalls(t, [call("a", "NOVA Q4"), call("b", "Autre client"), call("c", "SANTE_EHPAD", "KBB"), call("d", "nova_q4")]);
  assert.deepEqual((await db.call.findMany({ where: { orgId }, orderBy: { externalId: "asc" }, select: { externalId: true } })).map((c) => c.externalId), ["a", "c", "d"]);
});

test("un complément (transcription) ne fait pas entrer un appel non partagé", async () => {
  const { t, orgId } = await setup({ lists: ["NOVA Q4"], workspaces: [] });
  await upsertCalls(t, [{ externalId: "z", startedAt: new Date(), durationSec: 0, status: "", connected: false, meetingBooked: false, transcript: [{ s: "A", t: "bonjour" }] } as any], { partial: true });
  assert.equal(await db.call.count({ where: { orgId } }), 0);
});
