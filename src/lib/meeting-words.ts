import type { TranscriptLine } from "./providers/types";

/**
 * Champ lexical d'un rendez-vous posé. Un appel n'est compté « rendez-vous pris » que si son résumé ou sa
 * transcription en contient au moins un mot, même quand l'outil d'appel l'a coché. Sans ces mots : pas de rendez-vous.
 */
export const MEETING_WORDS = /rendez[- ]?vous|\brdv\b|visio|\bd[ée]mo\b|cr[ée]neau|calendrier|agenda|invitation|\bteams\b|\bzoom\b|google meet|on se (voit|cale|retrouve)|je vous (envoie|bloque|cale)|disponibilit/i;

export function meetingText(summary?: string | null, transcript?: unknown, extra?: string | null) {
  const tr = Array.isArray(transcript) ? (transcript as TranscriptLine[]).map((l) => l?.t || "").join("\n") : "";
  return `${summary || ""}\n${extra || ""}\n${tr}`;
}

export const hasMeetingWords = (text: string) => MEETING_WORDS.test(text);
