import type { Call } from "@prisma/client";
import { db } from "./db";
import { sendEmail, recurringHeaders } from "./email";
import { dayKey, fmtDuration, TZ, weekdayParis } from "./format";

const APP = () => process.env.APP_URL || "http://localhost:3000";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Adresses du récap : séparées par des virgules, points-virgules ou espaces. Au plus 10, sans doublon. */
export function parseRecapEmails(raw: string): { emails: string[]; bad: string[] } {
  const parts = raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
  const emails = [...new Set(parts.filter((e) => EMAIL.test(e) && e.length <= 254))].slice(0, 10);
  return { emails, bad: parts.filter((e) => !EMAIL.test(e)) };
}

export type RepLine = { rep: string; calls: number; connected: number; meetings: number; talkSec: number };

/** Chiffres de la journée, par appelant (les rendez-vous sont listés à part). */
export function summarize(calls: Pick<Call, "repName" | "connected" | "meetingBooked" | "durationSec">[]) {
  const by = new Map<string, RepLine>();
  for (const c of calls) {
    const rep = c.repName.trim() || "Sans nom";
    const l = by.get(rep) || { rep, calls: 0, connected: 0, meetings: 0, talkSec: 0 };
    l.calls++; if (c.connected) l.connected++; if (c.meetingBooked) l.meetings++; l.talkSec += c.durationSec || 0;
    by.set(rep, l);
  }
  const reps = [...by.values()].sort((a, b) => b.meetings - a.meetings || b.calls - a.calls);
  const total = reps.reduce((t, r) => ({ rep: "Total", calls: t.calls + r.calls, connected: t.connected + r.connected, meetings: t.meetings + r.meetings, talkSec: t.talkSec + r.talkSec }), { rep: "Total", calls: 0, connected: 0, meetings: 0, talkSec: 0 });
  return { reps, total };
}

const longDay = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });

/** Chiffres qu'on peut choisir d'envoyer. */
export const RECAP_STATS = [
  { id: "calls", label: "Appels passés" },
  { id: "connected", label: "Appels décrochés" },
  { id: "rate", label: "Taux de décroché" },
  { id: "meetings", label: "Rendez-vous pris" },
  { id: "talk", label: "Temps au téléphone" },
  { id: "rdv", label: "Détail des rendez-vous (prospect, société)" },
] as const;
export type RecapStat = (typeof RECAP_STATS)[number]["id"];
const ALL_STATS = RECAP_STATS.map((x) => x.id) as RecapStat[];
const rate = (r: RepLine) => (r.calls ? `${Math.round((r.connected / r.calls) * 100)} %` : "–");

export function recapHtml(name: string, day: string, calls: Call[], link: string, stats: RecapStat[] = ALL_STATS, intro = "les appels du") {
  const on = (k: RecapStat) => stats.includes(k);
  const { reps, total } = summarize(calls);
  const td = "padding:8px 10px;border-bottom:1px solid #EEE5D6;text-align:right";
  const cols: [RecapStat, string, (r: RepLine) => string][] = ([["calls", "Appels", (r) => String(r.calls)], ["connected", "Décrochés", (r) => String(r.connected)], ["rate", "Taux", rate], ["meetings", "RDV", (r) => String(r.meetings)], ["talk", "Au téléphone", (r) => fmtDuration(r.talkSec)]] as [RecapStat, string, (r: RepLine) => string][]).filter(([k]) => on(k));
  const row = (r: RepLine, bold = false) => `<tr style="${bold ? "font-weight:700" : ""}"><td style="${td};text-align:left">${esc(r.rep)}</td>${cols.map(([, , v]) => `<td style="${td}">${v(r)}</td>`).join("")}</tr>`;
  const table = cols.length ? `<table style="border-collapse:collapse;width:100%;font-size:14px"><tr style="color:#59628A;font-size:12px"><th style="${td};text-align:left">Appelant</th>${cols.map(([, h]) => `<th style="${td}">${h}</th>`).join("")}</tr>${reps.map((r) => row(r)).join("")}${reps.length > 1 ? row(total, true) : ""}</table>` : "";
  const headline = [on("calls") && `${total.calls} appels`, on("connected") && `${total.connected} décrochés`, on("rate") && `${rate(total)} de décroché`, on("meetings") && `${total.meetings} rendez-vous`, on("talk") && `${fmtDuration(total.talkSec)} au téléphone`].filter(Boolean).join(", ");
  const rdv = on("rdv") ? calls.filter((c) => c.meetingBooked) : [];
  const rdvList = rdv.length ? `<p style="margin:24px 0 8px;font-weight:700">Rendez-vous pris · ${rdv.length}</p><ul style="margin:0;padding-left:18px">${rdv.slice(0, 30).map((c) => `<li style="margin:4px 0">${esc([c.firstName, c.lastName].filter(Boolean).join(" ") || "Prospect")}${c.company ? ` (${esc(c.company)})` : ""} · par ${esc(c.repName || "—")}</li>`).join("")}</ul>` : "";
  return `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#140700"><p style="font-size:20px;font-weight:900;letter-spacing:.02em;margin:0 0 14px;font-family:'Arial Black',Arial,sans-serif">TRUSTPIPE<sup style="font-size:9px;font-weight:700;margin-left:2px">TM</sup></p><p style="font-size:18px;font-weight:700;margin:0">${esc(name)} : ${esc(intro)} ${esc(day)}</p>${headline ? `<p style="margin:6px 0 18px;color:#59628A">${esc(headline)}.</p>` : ""}${table}${rdvList}<p style="margin-top:24px"><a href="${esc(link)}" style="display:inline-block;background:#FF5A1F;color:#140700;padding:12px 20px;border-radius:4px;text-decoration:none;font-weight:600">Voir le détail des appels</a></p><p style="color:#59628A;font-size:12px">Récap envoyé automatiquement par Trustpipe.</p></div>`;
}

export function recapText(name: string, day: string, calls: Pick<Call, "repName" | "connected" | "meetingBooked" | "durationSec">[], intro = "les appels du") {
  const { reps, total } = summarize(calls);
  return [`${name} : ${intro} ${day}`, `${total.calls} appels, ${total.connected} décrochés, ${total.meetings} rendez-vous.`, "", ...reps.map((r) => `${r.rep} : ${r.calls} appels, ${r.connected} décrochés, ${r.meetings} RDV, ${fmtDuration(r.talkSec)} au téléphone`)].join("\n");
}

/** Chaque matin : récap des appels de la veille, envoyé aux adresses choisies (espace entier et fiches client). */
export async function runCallRecap(now = new Date()) {
  const yesterday = new Date(now.getTime() - 24 * 3600_000), key = dayKey(yesterday), day = longDay(yesterday);
  const orgs = await db.organization.findMany({
    where: { OR: [{ subscriptionStatus: { in: ["active", "past_due"] } }, { subscriptionStatus: "trialing", trialEndsAt: { gt: now } }] },
    include: { clients: { where: { archivedAt: null, recapEmails: { not: "" } } } },
  });
  let emails = 0;
  for (const org of orgs) {
    if (!org.recapEmails && !org.clients.length) continue;
    const all = (await db.call.findMany({ where: { orgId: org.id, kind: "call", startedAt: { gte: new Date(now.getTime() - 56 * 3600_000), lte: now } } })).filter((c) => dayKey(c.startedAt) === key);
    if (!all.length) continue;
    const send = async (raw: string, name: string, calls: Call[], link: string, settings: string) => {
      if (!calls.length) return;
      for (const to of parseRecapEmails(raw).emails) {
        await sendEmail(to, `${name} : ${calls.length} appels hier`, recapHtml(name, day, calls, link), recapText(name, day, calls), recurringHeaders(settings)).then(() => emails++, () => {});
      }
    };
    if (org.recapEmails) await send(org.recapEmails, org.name, all, `${APP()}/app/calls`, `${APP()}/app/settings`);
    for (const c of org.clients) await send(c.recapEmails, c.publicName || c.name, all.filter((x) => x.clientId === c.id), `${APP()}/portal/${c.id}`, `${APP()}/portal/${c.id}`);
  }
  return { emails };
}

/* ---------- Récaps programmés (par client, au choix : fréquence, chiffres, appelants, listes) ---------- */

export const FREQ_LABEL: Record<string, string> = { daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" };
export const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

type Schedule = { frequency: string; weekday: number; lastSentAt: Date | null };

/** Le récap doit-il partir aujourd'hui (heure de Paris) ? Jamais deux fois le même jour. */
export function isDue(s: Schedule, now = new Date()) {
  if (s.lastSentAt && dayKey(s.lastSentAt) === dayKey(now)) return false;
  if (s.frequency === "weekly") return weekdayParis(now) === s.weekday;
  if (s.frequency === "monthly") return dayKey(now).endsWith("-01");
  return true;
}

/** Période couverte : la veille, les 7 derniers jours, ou le mois précédent (jours de Paris, bornes incluses). */
export function periodOf(frequency: string, now = new Date()) {
  const day = (n: number) => dayKey(new Date(now.getTime() - n * 24 * 3600_000));
  if (frequency === "weekly") return { from: day(7), to: day(1), label: `du ${shortDay(new Date(now.getTime() - 7 * 864e5))} au ${shortDay(new Date(now.getTime() - 864e5))}`, intro: "les appels", span: 9 };
  if (frequency === "monthly") {
    const prev = new Date(now.getTime() - 864e5), k = dayKey(prev);
    return { from: `${k.slice(0, 7)}-01`, to: k, label: prev.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: TZ }), intro: "les appels de", span: 33 };
  }
  return { from: day(1), to: day(1), label: longDay(new Date(now.getTime() - 864e5)), intro: "les appels du", span: 2 };
}
const shortDay = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: TZ });

/** Appels retenus pour un récap : ceux du client, sur la période, des appelants et des listes choisis. */
export function pickCalls<T extends Pick<Call, "startedAt" | "repName" | "listName">>(calls: T[], s: { reps: string[]; lists: string[] }, from: string, to: string) {
  return calls.filter((c) => { const k = dayKey(c.startedAt); return k >= from && k <= to && (!s.reps.length || s.reps.includes(c.repName)) && (!s.lists.length || s.lists.includes(c.listName)); });
}

/** Envoie un récap programmé (ou un essai). Renvoie le nombre d'adresses servies. */
export async function sendSchedule(id: string, now = new Date(), force = false) {
  const s = await db.recapSchedule.findUnique({ where: { id }, include: { client: true } });
  if (!s || (!force && (!s.active || !isDue(s, now)))) return 0;
  const p = periodOf(s.frequency, now);
  const raw = await db.call.findMany({ where: { clientId: s.clientId, kind: "call", startedAt: { gte: new Date(now.getTime() - p.span * 864e5), lte: now } } });
  const calls = pickCalls(raw, s, p.from, p.to);
  const name = s.client.publicName || s.client.name;
  const link = s.client.shareToken ? `${APP()}/suivi/${s.client.shareToken}` : APP();
  const stats = (s.stats.length ? s.stats : ALL_STATS) as RecapStat[];
  let sent = 0;
  if (calls.length || force) {
    for (const to of parseRecapEmails(s.emails).emails) {
      await sendEmail(to, `${name} : récap des appels (${p.label})`, recapHtml(name, p.label, calls, link, stats, p.intro), recapText(name, p.label, calls, p.intro), { "List-Unsubscribe": "<mailto:bonjour@trustpipe.fr?subject=Ne%20plus%20recevoir%20le%20r%C3%A9cap>" }).then(() => sent++, () => {});
    }
  }
  if (!force) await db.recapSchedule.update({ where: { id }, data: { lastSentAt: now } });
  return sent;
}

/** Tâche du matin : tous les récaps programmés qui doivent partir aujourd'hui. */
export async function runSchedules(now = new Date()) {
  const list = await db.recapSchedule.findMany({
    where: { active: true, client: { archivedAt: null }, org: { OR: [{ subscriptionStatus: { in: ["active", "past_due"] } }, { subscriptionStatus: "trialing", trialEndsAt: { gt: now } }] } },
    select: { id: true, frequency: true, weekday: true, lastSentAt: true },
  });
  let emails = 0;
  for (const s of list) if (isDue(s, now)) emails += await sendSchedule(s.id, now).catch(() => 0);
  return { schedules: list.length, emails };
}
