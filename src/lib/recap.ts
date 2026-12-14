import type { Call } from "@prisma/client";
import { db } from "./db";
import { sendEmail, recurringHeaders } from "./email";
import { dayKey, fmtDuration, TZ } from "./format";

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

export function recapHtml(name: string, day: string, calls: Call[], link: string) {
  const { reps, total } = summarize(calls);
  const td = "padding:8px 10px;border-bottom:1px solid #EEE5D6;text-align:right";
  const row = (r: RepLine, bold = false) => `<tr style="${bold ? "font-weight:700" : ""}"><td style="${td};text-align:left">${esc(r.rep)}</td><td style="${td}">${r.calls}</td><td style="${td}">${r.connected}</td><td style="${td}">${r.meetings}</td><td style="${td}">${fmtDuration(r.talkSec)}</td></tr>`;
  const rdv = calls.filter((c) => c.meetingBooked);
  const rdvList = rdv.length ? `<p style="margin:24px 0 8px;font-weight:700">Rendez-vous pris · ${rdv.length}</p><ul style="margin:0;padding-left:18px">${rdv.slice(0, 30).map((c) => `<li style="margin:4px 0">${esc([c.firstName, c.lastName].filter(Boolean).join(" ") || "Prospect")}${c.company ? ` (${esc(c.company)})` : ""} · par ${esc(c.repName || "—")}</li>`).join("")}</ul>` : "";
  return `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#140700"><p style="font-size:20px;font-weight:900;letter-spacing:.02em;margin:0 0 14px;font-family:'Arial Black',Arial,sans-serif">TRUSTPIPE<sup style="font-size:9px;font-weight:700;margin-left:2px">TM</sup></p><p style="font-size:18px;font-weight:700;margin:0">${esc(name)} : les appels du ${esc(day)}</p><p style="margin:6px 0 18px;color:#59628A">${total.calls} appels, ${total.connected} décrochés, ${total.meetings} rendez-vous.</p><table style="border-collapse:collapse;width:100%;font-size:14px"><tr style="color:#59628A;font-size:12px"><th style="${td};text-align:left">Appelant</th><th style="${td}">Appels</th><th style="${td}">Décrochés</th><th style="${td}">RDV</th><th style="${td}">Au téléphone</th></tr>${reps.map((r) => row(r)).join("")}${reps.length > 1 ? row(total, true) : ""}</table>${rdvList}<p style="margin-top:24px"><a href="${esc(link)}" style="display:inline-block;background:#FF5A1F;color:#140700;padding:12px 20px;border-radius:4px;text-decoration:none;font-weight:600">Voir le détail des appels</a></p><p style="color:#59628A;font-size:12px">Récap envoyé chaque matin. Les adresses se changent dans les réglages de Trustpipe.</p></div>`;
}

function recapText(name: string, day: string, calls: Call[]) {
  const { reps, total } = summarize(calls);
  return [`${name} : les appels du ${day}`, `${total.calls} appels, ${total.connected} décrochés, ${total.meetings} rendez-vous.`, "", ...reps.map((r) => `${r.rep} : ${r.calls} appels, ${r.connected} décrochés, ${r.meetings} RDV, ${fmtDuration(r.talkSec)} au téléphone`)].join("\n");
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
