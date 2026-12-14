import { test } from "node:test";
import assert from "node:assert/strict";

// Récap quotidien des appels par email : adresses au choix, chiffres par appelant.
const { parseRecapEmails, summarize, recapHtml } = await import("../src/lib/recap");

test("récap : une ou plusieurs adresses, nettoyées et sans doublon", () => {
  assert.deepEqual(parseRecapEmails(" Gus@Boite.fr, gus@boite.fr; ami@x.io ").emails, ["gus@boite.fr", "ami@x.io"]);
  assert.deepEqual(parseRecapEmails("").emails, []);
  assert.deepEqual(parseRecapEmails("pasunmail, a@b.fr").bad, ["pasunmail"]);
  assert.equal(parseRecapEmails(Array.from({ length: 15 }, (_, i) => `u${i}@x.fr`).join(",")).emails.length, 10);
});

test("récap : chiffres par appelant et total", () => {
  const c = (repName: string, connected: boolean, meetingBooked: boolean, durationSec: number) => ({ repName, connected, meetingBooked, durationSec });
  const { reps, total } = summarize([c("Lionel", true, true, 120), c("Lionel", false, false, 0), c("Ana", true, false, 60)]);
  assert.equal(reps[0].rep, "Lionel");
  assert.deepEqual({ ...reps[0] }, { rep: "Lionel", calls: 2, connected: 1, meetings: 1, talkSec: 120 });
  assert.equal(total.calls, 3); assert.equal(total.meetings, 1); assert.equal(total.talkSec, 180);
});

test("récap : le texte de l'email échappe les noms", () => {
  const call = { repName: "<b>x</b>", connected: true, meetingBooked: true, durationSec: 30, firstName: "Jo", lastName: "", company: "A&B" } as never;
  const html = recapHtml("Boîte", "lundi 14 décembre", [call], "https://t.fr/app/calls");
  assert.ok(html.includes("&lt;b&gt;x&lt;/b&gt;") && html.includes("A&amp;B") && !html.includes("<b>x</b>"));
});

test("récaps programmés : jour d'envoi, période, filtres, chiffres choisis", async () => {
  const { isDue, periodOf, pickCalls, recapHtml } = await import("../src/lib/recap.ts");
  const mon = new Date("2026-12-14T05:45:00Z"); // lundi
  assert.equal(isDue({ frequency: "daily", weekday: 0, lastSentAt: null }, mon), true);
  assert.equal(isDue({ frequency: "daily", weekday: 0, lastSentAt: new Date("2026-12-14T05:00:00Z") }, mon), false);
  assert.equal(isDue({ frequency: "weekly", weekday: 0, lastSentAt: null }, mon), true);
  assert.equal(isDue({ frequency: "weekly", weekday: 2, lastSentAt: null }, mon), false);
  assert.equal(isDue({ frequency: "monthly", weekday: 0, lastSentAt: null }, mon), false);
  assert.equal(isDue({ frequency: "monthly", weekday: 0, lastSentAt: null }, new Date("2027-01-01T05:45:00Z")), true);
  assert.deepEqual([periodOf("weekly", mon).from, periodOf("weekly", mon).to], ["2026-12-07", "2026-12-13"]);
  const m = periodOf("monthly", new Date("2027-01-01T05:45:00Z"));
  assert.deepEqual([m.from, m.to], ["2026-12-01", "2026-12-31"]);
  const calls = [
    { startedAt: new Date("2026-12-13T10:00:00Z"), repName: "Léa", listName: "A", connected: true, meetingBooked: true, durationSec: 60, prospectName: "P", prospectCompany: "X" },
    { startedAt: new Date("2026-12-13T11:00:00Z"), repName: "Tom", listName: "A", connected: false, meetingBooked: false, durationSec: 0, prospectName: "Q", prospectCompany: "Y" },
    { startedAt: new Date("2026-12-12T11:00:00Z"), repName: "Léa", listName: "B", connected: false, meetingBooked: false, durationSec: 0, prospectName: "R", prospectCompany: "Z" },
  ];
  assert.equal(pickCalls(calls, { reps: [], lists: [] }, "2026-12-13", "2026-12-13").length, 2);
  assert.equal(pickCalls(calls, { reps: ["Léa"], lists: [] }, "2026-12-07", "2026-12-13").length, 2);
  assert.equal(pickCalls(calls, { reps: ["Léa"], lists: ["B"] }, "2026-12-07", "2026-12-13").length, 1);
  const html = recapHtml("Acme", "13 décembre", calls as never, "https://x", ["meetings"]);
  assert.match(html, /RDV/);
  assert.doesNotMatch(html, /Décrochés/);
});
