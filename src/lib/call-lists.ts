import Papa from "papaparse";
import { db } from "./db";
import { open, seal } from "./crypto";
import { csvCell } from "./csv";
import { getProvider, SOURCE_LABEL } from "./providers";
import type { Prospect } from "./providers/types";
import { shareScopeOf } from "./ingest";
import type { Prisma } from "@prisma/client";

/** Colonnes reconnues dans le fichier envoyé (français, anglais, exports des outils courants). */
const COLS: [keyof Prospect, RegExp][] = [
  ["firstName", /^(pr[ée]nom|first ?name|firstname|given name)$/],
  ["lastName", /^(nom|nom de famille|last ?name|lastname|surname|family name)$/],
  ["company", /^(entreprise|soci[ée]t[ée]|company|company name|organisation|organization|raison sociale|compte|account)$/],
  ["title", /^(poste|fonction|titre|title|job title|jobtitle|position|role|r[ôo]le)$/],
  ["phone", /^(t[ée]l[ée]phone|tel|t[ée]l|phone|phone number|num[ée]ro|mobile|portable|t[ée]l[ée]phone mobile|mobile phone|phonenumber1|direct)$/],
  ["phone2", /^(t[ée]l[ée]phone 2|tel 2|phone 2|standard|t[ée]l[ée]phone fixe|fixe|phonenumber2|company phone)$/],
  ["email", /^(e-?mail|adresse e-?mail|mail|courriel|email address|work email)$/],
  ["linkedin", /^(linkedin|linkedin url|profil linkedin|linkedinurl|url linkedin)$/],
  ["note", /^(note|notes|commentaire|commentaires|comment|contexte)$/],
];
const key = (h: string) => h.trim().toLowerCase().replace(/[_.]+/g, " ").replace(/\s+/g, " ");

/** Lit un fichier CSV de prospects (séparateur et en-têtes détectés). Renvoie les prospects et les colonnes reconnues. */
export function parseProspects(text: string): { rows: Prospect[]; found: string[] } {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
  const map = new Map<string, keyof Prospect>();
  for (const h of res.meta.fields || []) { const k = key(h); const hit = COLS.find(([, re]) => re.test(k)); if (hit && ![...map.values()].includes(hit[0])) map.set(h, hit[0]); }
  // « Nom complet » sans prénom séparé : on coupe au premier espace.
  const full = (res.meta.fields || []).find((h) => /^(nom complet|full ?name|name|contact)$/.test(key(h)));
  const rows: Prospect[] = [];
  for (const r of res.data.slice(0, 5000)) {
    const p: Prospect = { firstName: "", lastName: "", company: "", title: "", phone: "", phone2: "", email: "", linkedin: "", note: "" };
    for (const [h, k] of map) p[k] = String(r[h] ?? "").trim().slice(0, 500);
    if (full && !p.firstName && !p.lastName) { const [a, ...b] = String(r[full] ?? "").trim().split(/\s+/); p.firstName = a || ""; p.lastName = b.join(" "); }
    if (p.firstName || p.lastName || p.email || p.phone) rows.push(p);
  }
  return { rows, found: [...new Set(map.values())] };
}

/** Fichier prêt à importer dans n'importe quel outil d'appel (colonnes standard, encodage lisible par Excel). */
export function prospectsCsv(rows: Prospect[]): string {
  const head = ["Prénom", "Nom", "Entreprise", "Poste", "Téléphone", "Téléphone 2", "Email", "LinkedIn", "Note"];
  const lines = rows.map((r) => [r.firstName, r.lastName, r.company, r.title, r.phone, r.phone2, r.email, r.linkedin, r.note].map(csvCell).join(","));
  return "﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n");
}

export const listRows = (data: string) => open<Prospect[]>(data);

/**
 * Envoie une liste au commercial : on la crée directement dans son outil quand il le permet (Minari aujourd'hui),
 * sinon on la lui envoie par email, prête à importer. Dans tous les cas, la liste est déjà rangée chez lui et partagée
 * avec l'entreprise : ses appels remontent dès le premier coup de fil, sans rien régler.
 */
export async function sendCallList(orgId: string, clientId: string, name: string, rows: Prospect[]) {
  const [org, rep] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true } }),
    db.client.findFirstOrThrow({ where: { id: clientId, orgId }, include: { integrations: true, members: { include: { user: { select: { email: true } } } } } }),
  ]);
  // 1. Rangée et partagée d'office : règle de liste chez ce commercial, et liste ajoutée à ce qu'il partage depuis son propre outil.
  const low = name.trim().toLowerCase();
  if (!(await db.clientRule.count({ where: { orgId, clientId, field: "list", value: { equals: name, mode: "insensitive" } } })))
    await db.clientRule.create({ data: { orgId, clientId, field: "list", value: name, provider: null } });
  for (const i of rep.integrations) {
    const share = shareScopeOf(i.settings);
    if (!getProvider(i.provider).listNames) continue;
    const next = { lists: [...new Set([...(share?.lists || []), name])].filter((x, k, a) => a.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === k), workspaces: share?.workspaces || [] };
    if (share?.lists.some((x) => x.toLowerCase() === low)) continue;
    const settings = { ...((i.settings && typeof i.settings === "object" ? i.settings : {}) as Record<string, unknown>), share: next };
    await db.integration.update({ where: { id: i.id }, data: { settings: settings as Prisma.InputJsonValue } });
  }
  // 2. Créée dans l'outil du commercial (le sien d'abord, sinon celui de l'entreprise s'il appelle depuis celui-là).
  const orgTools = await db.integration.findMany({ where: { orgId, clientId: null, status: { not: "paused" } } });
  let via = "", note = "";
  for (const i of [...rep.integrations, ...orgTools]) {
    const p = getProvider(i.provider);
    if (!p.pushList) continue;
    const creds = open<Record<string, string>>(i.credentials);
    try {
      await p.pushList(creds, name, rows, { workspace: i.clientId ? undefined : rep.name });
      via = i.provider; note = `Créée dans ${SOURCE_LABEL[i.provider] || p.label}${i.clientId ? "" : " (outil de l'entreprise)"}`;
      break;
    } catch (e) { note = `${SOURCE_LABEL[i.provider] || p.label} : ${e instanceof Error ? e.message : "refus"}`; }
    finally { if (creds.__dirty) { delete creds.__dirty; await db.integration.update({ where: { id: i.id }, data: { credentials: seal(creds) } }).catch(() => {}); } }
  }
  // 3. Toujours prévenu par email, avec le fichier prêt à importer (indispensable si l'outil n'a pas pu la créer).
  const csv = prospectsCsv(rows);
  const { sendEmail } = await import("./email");
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  const inTool = via ? `Elle est déjà dans votre ${SOURCE_LABEL[via] || via} : vous n'avez qu'à appeler.` : `Importez le fichier joint dans votre outil d'appel en gardant exactement ce nom de liste : « ${name} ».`;
  const text = `${org.name} vous envoie une liste à appeler : « ${name} » (${rows.length} prospects).\n\n${inTool}\n\nVos appels de cette liste remontent automatiquement chez ${org.name} dans Trustpipe, rien à régler.`;
  const html = `<p><b>${esc(org.name)}</b> vous envoie une liste à appeler : <b>« ${esc(name)} »</b> (${rows.length} prospects).</p><p>${esc(inTool)}</p><p style="color:#666">Vos appels de cette liste remontent automatiquement chez ${esc(org.name)} dans Trustpipe, rien à régler.</p>`;
  const file = `${name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "liste"}.csv`;
  let mailed = 0;
  for (const m of rep.members) {
    try { await sendEmail(m.user.email, `${org.name} : nouvelle liste à appeler (${rows.length})`, html, text, undefined, [{ filename: file, content: Buffer.from(csv, "utf8").toString("base64") }]); mailed++; } catch { /* l'envoi suivant peut passer */ }
  }
  if (!via) { via = mailed ? "email" : ""; note = [note, mailed ? `Envoyée par email (${mailed})` : "Pas encore envoyée : invitez le commercial pour qu'il la reçoive"].filter(Boolean).join(" · "); }
  return db.callList.create({ data: { orgId, clientId, name, data: seal(rows), count: rows.length, deliveredVia: via, deliveryNote: note.slice(0, 500) } });
}
