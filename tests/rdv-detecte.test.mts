import { test, after } from "node:test";
import assert from "node:assert/strict";

// Rendez-vous pris dans la conversation mais pas coché dans l'outil : compté, une fois par prospect, et la synchro suivante
// (où l'outil dit toujours « pas de rendez-vous ») ne le retire pas.
process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
const { db } = await import("../src/lib/db");
const { upsertCalls } = await import("../src/lib/ingest");
const { bookFromConversation } = await import("../src/lib/ai");
const orgs: string[] = [];
after(async () => { await db.organization.deleteMany({ where: { id: { in: orgs } } }); await db.$disconnect(); });
const call = (id: string, day: string, over: Record<string, unknown> = {}) => ({ externalId: id, startedAt: new Date(`2026-12-${day}T10:00:00Z`), durationSec: 180, status: "connected", connected: true, meetingBooked: false, firstName: "Jean", lastName: "Dupont", company: "Acme", phone: "+33612345678", summary: "- Rendez-vous fixé jeudi 10 h en visio.", ...over });

test("rendez-vous repéré dans la conversation : compté, et pas défait par la synchro suivante", async () => {
  const org = await db.organization.create({ data: { name: `rdvia_${Date.now()}`, plan: "premium", subscriptionStatus: "active", trialEndsAt: new Date() } }); orgs.push(org.id);
  const t = { orgId: org.id, provider: "minari" };
  await upsertCalls(t, [call("a", "07")]);
  const a = (await db.call.findFirst({ where: { orgId: org.id } }))!;
  assert.equal(await bookFromConversation(a.id), true);
  await upsertCalls(t, [call("a", "07", { durationSec: 181 })]); // l'outil renvoie l'appel, toujours sans rendez-vous
  const after1 = (await db.call.findFirst({ where: { orgId: org.id } }))!;
  assert.equal(after1.meetingBooked, true);
  assert.equal(after1.aiMeeting, true);
  // Un deuxième « rendez-vous » avec le même prospect 2 jours plus tard : suivi, pas un nouveau rendez-vous.
  await upsertCalls(t, [call("b", "09")]);
  const b = (await db.call.findFirst({ where: { orgId: org.id, externalId: "b" } }))!;
  assert.equal(await bookFromConversation(b.id), false);
  assert.equal(await db.call.count({ where: { orgId: org.id, meetingBooked: true } }), 1);
});

test("un rendez-vous refusé à la main n'est jamais recompté automatiquement", async () => {
  const org = await db.organization.create({ data: { name: `rdvia2_${Date.now()}`, plan: "premium", subscriptionStatus: "active", trialEndsAt: new Date() } }); orgs.push(org.id);
  await upsertCalls({ orgId: org.id, provider: "minari" }, [call("c", "08")]);
  const c = (await db.call.findFirst({ where: { orgId: org.id } }))!;
  await db.call.update({ where: { id: c.id }, data: { meetingManual: false } });
  assert.equal(await bookFromConversation(c.id), false);
  assert.equal((await db.call.findUnique({ where: { id: c.id } }))!.meetingBooked, false);
});
