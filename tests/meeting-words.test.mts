import { test } from "node:test";
import assert from "node:assert/strict";
const { hasMeetingWords, meetingText } = await import("../src/lib/meeting-words.ts");

test("rendez-vous compté seulement avec le vocabulaire d'un rendez-vous posé", () => {
  assert.equal(hasMeetingWords(meetingText("RDV fixé mardi 14h en visio")), true);
  assert.equal(hasMeetingWords(meetingText("", [{ s: "A", t: "je vous envoie l'invitation Teams", ts: "" }])), true);
  assert.equal(hasMeetingWords(meetingText("Rappel convenu demain à 10h.")), false);
  assert.equal(hasMeetingWords(meetingText("", [])), false);
});
