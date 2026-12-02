import { http, num, Provider, NormalizedCall, str, toDate, trimTranscript, ProviderError, type Prospect } from "./types";
import { callTool, type McpCreds } from "../mcp";

// Format des appels Minari (observé sur leurs données) : { data: [...], has_more, next_cursor }.
// L'URL de base est configurable : à confirmer dans Minari > Settings > API & webhook.
const base = (c: Record<string, string>) => (c.baseUrl || process.env.MINARI_API_BASE || "https://api.minari.ai/v1").replace(/\/$/, "");
const headers = (c: Record<string, string>) => ({ Authorization: `Bearer ${c.apiKey}`, "x-api-key": c.apiKey, Accept: "application/json" });
const day = (d: Date) => d.toISOString().slice(0, 10);

type MinariCall = Record<string, any>;

/** Noms des espaces de travail Minari (un espace = un client), lus une fois par synchro. */
async function workspaceNames(c: Record<string, string>): Promise<Map<string, string>> {
  const res = (c.accessToken
    ? await callTool(c as McpCreds, "Minari", "list_workspaces", {}).catch(() => null)
    : await http(`${base(c)}/workspaces`, { headers: headers(c), label: "Minari" }).catch(() => null)) as any;
  return new Map(((res?.data || res?.workspaces || []) as any[]).map((w) => [str(w.workspace_id ?? w.workspaceId ?? w.id), str(w.name)]));
}

function map(c: MinariCall, ws?: Map<string, string>): NormalizedCall {
  const st = str(c.status);
  const p = c.prospect || {};
  return {
    externalId: str(c.call_id || c.id),
    startedAt: toDate(c.started_at) || new Date(),
    durationSec: num(c.duration_seconds),
    direction: c.direction === "incoming" ? "inbound" : c.direction === "outgoing" ? "outbound" : undefined,
    status: st || "unknown",
    connected: st === "connected" || st === "meeting-booked",
    meetingBooked: !!c.meeting_booked || st === "meeting-booked",
    firstName: str(p.first_name),
    lastName: str(p.last_name),
    company: str(p.company),
    jobTitle: str(p.job_title),
    contactRef: str(p.contact_id),
    phone: str(c.direction === "incoming" ? c.from_number : c.to_number),
    email: str(p.email) || undefined,
    repName: str(c.user?.name),
    listName: str(c.list?.list_name),
    workspace: ws?.get(str(c.workspace_id)) || undefined,
    campaign: str(c.list?.list_id),
    summary: str(c.summary),
    objections: Array.isArray(c.objections) ? c.objections.map((o: any) => (typeof o === "string" ? o : str(o?.category))).filter(Boolean) : [],
    recordingUrl: c.public_call_link || null,
  };
}

export const minari: Provider = {
  id: "minari",
  label: "Minari",
  channels: ["call"],
  credentialFields: [
    { key: "apiKey", label: "Clé API Minari", type: "password", help: "Minari > Settings > API & webhook" },
    { key: "baseUrl", label: "URL de l'API", optional: true, help: "Laissez vide sauf indication de Minari" },
    { key: "listIds", label: "Ne synchroniser que ces listes (ids séparés par des virgules)", optional: true },
  ],
  help: "Appels, résumés, objections et transcriptions. Pour du temps réel, ajoutez aussi l'URL de webhook dans Minari.",
  /**
   * Écoute dans Trustpipe : la page de partage Minari (activée par « External call sharing ») expose le fichier audio
   * de l'appel via un lien signé de courte durée. On le relit à chaque écoute (voir /api/calls/[id]/audio).
   */
  async fetchAudio(_c, url, range) {
    const id = /^https:\/\/app\.minari\.ai\/shared\/([0-9a-f-]{36})$/i.exec(url)?.[1];
    if (!id) return null;
    const meta = await fetch(`https://app.minari.ai/api/public/call/${id}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
    if (!meta.ok) return null;
    const rec = str(((await meta.json().catch(() => null)) as any)?.recordingPublicUrl);
    if (!rec.startsWith("/api/")) return null;
    return fetch(`https://app.minari.ai${rec}`, { headers: range ? { Range: range } : {}, signal: AbortSignal.timeout(60_000) });
  },
  async test(c) {
    if (c.accessToken) { await callTool(c as McpCreds, "Minari", "list_workspaces", {}); return; }
    const end = new Date(Date.now() + 864e5), start = new Date(Date.now() - 864e5);
    await http(`${base(c)}/calls?start_date=${day(start)}&end_date=${day(end)}`, { headers: headers(c), label: "Minari" });
  },
  async *list(c, since) {
    const end = new Date(Date.now() + 864e5);
    const lists = str(c.listIds).split(",").map((s) => s.trim()).filter(Boolean);
    let cursor = "";
    const ws = await workspaceNames(c);
    for (let page = 0; page < 40; page++) {
      const q = new URLSearchParams({ start_date: day(since), end_date: day(end) });
      if (cursor) q.set("cursor", cursor);
      lists.forEach((l) => q.append("list_id", l));
      const res = (c.accessToken
        ? await callTool(c as McpCreds, "Minari", "list_calls", { start_date: day(since), end_date: day(end), ...(cursor ? { cursor } : {}), ...(lists.length ? { list_id: lists } : {}) })
        : await http(`${base(c)}/calls?${q}`, { headers: headers(c), label: "Minari" })) as any;
      const rows: MinariCall[] = res.data || res.calls || [];
      yield rows.filter((r) => !lists.length || lists.includes(str(r.list?.list_id))).map((r) => map(r, ws));
      if (!res.has_more || !res.next_cursor) break;
      // Minari renvoie les appels du plus récent au plus ancien et ne filtre qu'au jour près :
      // dès qu'une page atteint des appels antérieurs à `since`, la suite est déjà connue (évite la limite de requêtes).
      const oldest = rows.length ? new Date(str(rows[rows.length - 1]?.started_at)).getTime() : NaN;
      if (Number.isFinite(oldest) && oldest < since.getTime()) break;
      cursor = res.next_cursor;
    }
  },
  async details(c, id) {
    const res = (c.accessToken
      ? await callTool(c as McpCreds, "Minari", "get_call", { call_id: id })
      : await http(`${base(c)}/calls/${encodeURIComponent(id)}`, { headers: headers(c), label: "Minari" })) as any;
    const d = res.data || res;
    if (!d) return null;
    return {
      ...map(d),
      transcript: trimTranscript((d.transcript || []).map((l: any) => ({ s: str(l.speaker), t: str(l.text), ts: str(l.timestamp).slice(3, 8) }))),
      objDetails: (d.objections || []).filter((o: any) => typeof o === "object").map((o: any) => ({ category: str(o.category), summary: str(o.summary), rep_response: str(o.rep_response), passed: !!o.passed })),
      hasDetail: true,
    };
  },
  async listNames(c) {
    const out: { name: string; group?: string }[] = [];
    if (c.accessToken) {
      const wsName = await workspaceNames(c);
      let cursor = "";
      for (let page = 0; page < 20; page++) {
        const res = (await callTool(c as McpCreds, "Minari", "list_lists", cursor ? { cursor } : {})) as any;
        for (const l of (res?.data || []) as any[]) out.push({ name: str(l.name ?? l.list_name), group: wsName.get(str(l.workspaceId ?? l.workspace_id)) || undefined });
        if (!res?.has_more || !res?.next_cursor) break;
        cursor = res.next_cursor;
      }
    } else {
      const res = (await http(`${base(c)}/lists`, { headers: headers(c), label: "Minari" })) as any;
      for (const l of (res?.data || res?.lists || []) as any[]) out.push({ name: str(l.list_name ?? l.name) });
    }
    return out.filter((l) => l.name);
  },
  async pushList(c, name, rows: Prospect[], hint) {
    if (!c.accessToken) throw new ProviderError("Création de liste possible seulement avec Minari connecté en un clic.");
    // Plusieurs espaces de travail : la liste va dans celui qui porte le nom de l'entreprise (ou indiqué), sinon on ne devine pas.
    const ws = await workspaceNames(c);
    const loose = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s_\-]+/g, " ");
    let workspace_id: number | undefined;
    if (ws.size > 1) {
      const hit = [...ws.entries()].find(([, n]) => hint?.workspace && loose(n) === loose(hint.workspace));
      if (!hit) throw new ProviderError(`Plusieurs espaces dans Minari : aucun ne s'appelle « ${hint?.workspace || ""} ».`);
      workspace_id = Number(hit[0]);
    }
    const contacts = rows.map((r) => ({
      ...(r.firstName ? { firstName: r.firstName.slice(0, 255) } : {}), ...(r.lastName ? { lastName: r.lastName.slice(0, 255) } : {}),
      ...(r.company ? { company: r.company.slice(0, 255) } : {}), ...(r.title ? { title: r.title.slice(0, 255) } : {}),
      ...(r.email ? { email: r.email.slice(0, 255) } : {}), ...(r.phone ? { phoneNumber1: r.phone.slice(0, 255) } : {}),
      ...(r.phone2 ? { phoneNumber2: r.phone2.slice(0, 255) } : {}), ...(r.linkedin ? { linkedinUrl: r.linkedin.slice(0, 255) } : {}),
      ...(r.note ? { note: r.note.slice(0, 5000) } : {}),
    })).filter((x) => x.firstName || x.lastName || x.email);
    if (!contacts.length) throw new ProviderError("Aucun contact avec un nom ou un email.");
    await callTool(c as McpCreds, "Minari", "create_list", { name: name.slice(0, 255), contacts, ...(workspace_id ? { workspace_id } : {}) });
    return name;
  },
  webhookCallId(p: any) {
    return str(p?.call_id || p?.data?.call_id || p?.call?.call_id || p?.data?.id) || null;
  },
};
