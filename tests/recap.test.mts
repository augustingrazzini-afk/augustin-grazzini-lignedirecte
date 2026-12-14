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
