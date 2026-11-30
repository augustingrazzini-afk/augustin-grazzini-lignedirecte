import { test } from "node:test";
import assert from "node:assert/strict";

// Cas réel : 15 listes « INOOPA 01 … » remplacées par « INOOPA_30-11_Energie (1) », « INOOPA 30/11 – Telecom »…
// Une règle « La liste contient INOOPA » range les anciennes comme les nouvelles, quels que soient les séparateurs.
const { routeClient } = await import("../src/lib/ingest");
const rule = (field: string, value: string, clientId = "inoopa") => ({ id: "r", orgId: "o", clientId, provider: null, field, value, createdAt: new Date() });
const call = (listName: string) => ({ externalId: "x", startedAt: new Date(), durationSec: 0, status: "", connected: false, meetingBooked: false, listName });

test("« la liste contient » range les listes renommées ou recréées", () => {
  const rules = [rule("list_contains", "INOOPA")];
  for (const l of ["INOOPA 01 Assurance non-vie", "INOOPA_30-11_Energie (1)", "INOOPA 30/11 – Telecom", "inoopa_30-11_Assurance_non-vie"]) assert.equal(routeClient(call(l) as any, "minari", rules as any), "inoopa", l);
  assert.equal(routeClient(call("SANTE_EHPAD") as any, "minari", rules as any), null);
});

test("« la liste contient » ignore accents, tirets et soulignés", () => {
  const rules = [rule("list_contains", "assurance non-vie")];
  assert.equal(routeClient(call("INOOPA_30-11_Assurance_non-vie") as any, "minari", rules as any), "inoopa");
  assert.equal(routeClient(call("Énergie") as any, "minari", [rule("list_contains", "energie")] as any), "inoopa");
});

test("la règle exacte reste exacte", () => {
  assert.equal(routeClient(call("INOOPA_30-11_Telecom") as any, "minari", [rule("list", "INOOPA 02 Operateurs telecoms")] as any), null);
});
