import { test, after } from "node:test";
import assert from "node:assert/strict";

// Le patron envoie un fichier de prospects à un commercial : lu quel que soit le format courant (séparateur, en-têtes FR/EN),
// rangé chez le commercial et partagé d'office, sans fuite de contenu dangereux dans le fichier renvoyé.
process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");
const { db } = await import("../src/lib/db");
const { parseProspects, prospectsCsv, sendCallList, listRows } = await import("../src/lib/call-lists");
const { routeClient } = await import("../src/lib/ingest");
const orgs: string[] = [];
after(async () => { await db.organization.deleteMany({ where: { id: { in: orgs } } }); await db.$disconnect(); });

test("fichier français, point-virgule, nom complet ou prénom/nom séparés", () => {
  const a = parseProspects("Prénom;Nom;Société;Fonction;Téléphone;E-mail\nJean;Dupont;Acme;DG;+33 6 12 34 56 78;jean@acme.fr\n;;;;;\n");
  assert.equal(a.rows.length, 1);
  assert.deepEqual([a.rows[0].firstName, a.rows[0].company, a.rows[0].title, a.rows[0].phone], ["Jean", "Acme", "DG", "+33 6 12 34 56 78"]);
  const b = parseProspects("Full name,Company,Phone number\nMarie Curie Sklodowska,Radium,0601020304");
  assert.deepEqual([b.rows[0].firstName, b.rows[0].lastName, b.rows[0].phone], ["Marie", "Curie Sklodowska", "0601020304"]);
});

test("le fichier renvoyé neutralise les formules de tableur", () => {
  const csv = prospectsCsv([{ firstName: "=HYPERLINK(\"x\")", lastName: "", company: "", title: "", phone: "+33", phone2: "", email: "", linkedin: "", note: "" }]);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes(`"'+33"`));
});

test("envoyer une liste : règle créée, prospects chiffrés, appels de la liste rangés chez le commercial", async () => {
  const org = await db.organization.create({ data: { name: `liste_${Date.now()}`, plan: "premium", subscriptionStatus: "active", trialEndsAt: new Date() } });
  orgs.push(org.id);
  const rep = await db.client.create({ data: { orgId: org.id, name: "Sarah" } });
  const { rows } = parseProspects("Prénom,Nom,Téléphone\nJean,Dupont,0612345678\nLéa,Martin,0698765432");
  const l = await sendCallList(org.id, rep.id, "Inoopa – Courtiers", rows);
  assert.equal(l.count, 2);
  assert.ok(!l.data.includes("0612345678"), "les numéros sont chiffrés");
  assert.equal(listRows(l.data)[1].firstName, "Léa");
  const rules = await db.clientRule.findMany({ where: { orgId: org.id } });
  assert.equal(rules.length, 1);
  const call = { externalId: "x", startedAt: new Date(), durationSec: 0, status: "", connected: false, meetingBooked: false, listName: "Inoopa – Courtiers" };
  assert.equal(routeClient(call as any, "aircall", rules), rep.id);
  // Renvoyer la même liste ne crée pas une deuxième règle.
  await sendCallList(org.id, rep.id, "inoopa – courtiers", rows);
  assert.equal(await db.clientRule.count({ where: { orgId: org.id } }), 1);
});

test("un appel déjà rangé chez quelqu'un ne change pas de fiche à la synchro suivante", async () => {
  const { upsertCalls } = await import("../src/lib/ingest");
  const org = await db.organization.create({ data: { name: `garde_${Date.now()}`, plan: "premium", subscriptionStatus: "active", trialEndsAt: new Date() } });
  orgs.push(org.id);
  const gus = await db.client.create({ data: { orgId: org.id, name: "Gus" } }), lionel = await db.client.create({ data: { orgId: org.id, name: "Lionel" } });
  const t = { orgId: org.id, provider: "minari" };
  const c = { externalId: "k1", startedAt: new Date(), durationSec: 90, status: "connected", connected: true, meetingBooked: false, listName: "SANTE_EHPAD" };
  await upsertCalls(t, [c]);
  await db.call.updateMany({ where: { orgId: org.id }, data: { clientId: gus.id } }); // rangé à la main chez Gus
  await db.clientRule.create({ data: { orgId: org.id, clientId: lionel.id, field: "list", value: "SANTE_EHPAD" } });
  await upsertCalls(t, [{ ...c, durationSec: 95 }]); // l'outil renvoie l'appel (nuit)
  assert.equal((await db.call.findFirst({ where: { orgId: org.id } }))!.clientId, gus.id);
  await upsertCalls(t, [{ ...c, externalId: "k2" }]); // un nouvel appel de la liste suit la règle
  assert.equal((await db.call.findFirst({ where: { orgId: org.id, externalId: "k2" } }))!.clientId, lionel.id);
});

test("un deuxième branchement du même compte ne prend pas les appels déjà rangés ailleurs", async () => {
  const { upsertCalls } = await import("../src/lib/ingest");
  const org = await db.organization.create({ data: { name: `double_${Date.now()}`, plan: "premium", subscriptionStatus: "active", trialEndsAt: new Date() } });
  orgs.push(org.id);
  const cm = await db.client.create({ data: { orgId: org.id, name: "Client mystère" } }), kbb = await db.client.create({ data: { orgId: org.id, name: "KBB" } });
  await db.clientRule.create({ data: { orgId: org.id, clientId: cm.id, field: "workspace", value: "VERDALYS" } });
  const c = { externalId: "v1", startedAt: new Date(), durationSec: 60, status: "connected", connected: true, meetingBooked: false, listName: "x", workspace: "VERDALYS" };
  await upsertCalls({ orgId: org.id, provider: "webhook" }, [c]);
  // Le même compte rebranché par le commercial, depuis sa fiche KBB (outil sans choix de listes) :
  await upsertCalls({ orgId: org.id, provider: "webhook", integrationId: "autre", clientId: kbb.id }, [{ ...c, durationSec: 70 }]);
  assert.equal((await db.call.findFirst({ where: { orgId: org.id, externalId: "v1" } }))!.clientId, cm.id);
});
