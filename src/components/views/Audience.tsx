import { db } from "@/lib/db";
import { nb } from "@/lib/format";
import { AudienceOptOut } from "../client/AudienceOptOut";

type Row = { k: string; n: number };
const PAGE_LABEL: Record<string, string> = { "/": "Accueil", "/inscription": "Inscription", "/paiement": "Paiement", "/login": "Connexion", "/confidentialite": "Confidentialité", "/cgv": "CGV", "/assistant": "Assistant", "/claude": "Claude", "/demo": "Démo" };
const COUNTRY = new Intl.DisplayNames(["fr"], { type: "region" });
const country = (c: string) => { try { return c ? COUNTRY.of(c) || c : "Inconnu"; } catch { return c || "Inconnu"; } };

/** Mesure d'audience du site public (30 jours) : visiteurs, visites, pages, provenance, pays, appareils. */
export async function Audience() {
  const since = new Date(Date.now() - 30 * 864e5);
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }) + "T00:00:00+01:00");
  const week = new Date(Date.now() - 7 * 864e5);
  const tot = (from: Date) => db.$queryRaw<{ v: number; s: number; p: number; nv: number }[]>`
    SELECT count(DISTINCT "visitorId")::int AS v, count(DISTINCT NULLIF("sessionId", ''))::int AS s, count(*)::int AS p, count(DISTINCT "visitorId") FILTER (WHERE "newVisitor")::int AS nv
    FROM "PageView" WHERE "createdAt" >= ${from}`;
  const top = (col: "path" | "source" | "country" | "device" | "campaign", lim = 8) => db.$queryRawUnsafe<Row[]>(
    `SELECT "${col}" AS k, count(DISTINCT "visitorId")::int AS n FROM "PageView" WHERE "createdAt" >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT ${lim}`, since);
  const [[d], [w], [m], perDay, pages, sources, countries, devices, campaigns, entries] = await Promise.all([
    tot(today), tot(week), tot(since),
    db.$queryRaw<{ day: string; v: number; p: number }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS day, count(DISTINCT "visitorId")::int AS v, count(*)::int AS p
      FROM "PageView" WHERE "createdAt" >= ${new Date(Date.now() - 14 * 864e5)} GROUP BY 1 ORDER BY 1`,
    db.$queryRaw<{ k: string; n: number; p: number }[]>`SELECT path AS k, count(DISTINCT "visitorId")::int AS n, count(*)::int AS p FROM "PageView" WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 3 DESC LIMIT 12`,
    top("source"), top("country"), top("device", 3), top("campaign", 6),
    // Page d'arrivée de chaque visite
    db.$queryRaw<Row[]>`SELECT path AS k, count(*)::int AS n FROM (SELECT DISTINCT ON ("sessionId") path FROM "PageView" WHERE "createdAt" >= ${since} AND "sessionId" <> '' ORDER BY "sessionId", "createdAt") x GROUP BY 1 ORDER BY 2 DESC LIMIT 6`,
  ]);
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 864e5).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }));
  const series = days.map((day) => perDay.find((x) => x.day === day) || { day, v: 0, p: 0 });
  const max = Math.max(1, ...series.map((x) => x.v));
  const tiles: [string, string, string][] = [
    ["Visiteurs", String(m.v), `${d.v} aujourd'hui · ${w.v} en 7 jours`],
    ["Visites", String(m.s), `${d.s} aujourd'hui · ${w.s} en 7 jours`],
    ["Pages vues", String(m.p), m.s ? `${(m.p / m.s).toFixed(1).replace(".", ",")} pages par visite` : "–"],
    ["Nouveaux visiteurs", String(m.nv), m.v ? `${Math.round((m.nv / m.v) * 100)} % des visiteurs` : "–"],
  ];
  const list = (rows: Row[], label: (k: string) => string, unit = "visiteur") => !rows.length ? <p className="muted small">Rien pour l&apos;instant.</p> :
    <table className="table"><tbody>{rows.map((r) => <tr key={r.k}><td>{label(r.k)}</td><td style={{ textAlign: "right" }}>{nb(r.n, unit)}</td></tr>)}</tbody></table>;
  return (
    <div className="card mt">
      <h2>Mesure d&apos;audience (30 jours)</h2>
      <p className="muted small" style={{ margin: "0 0 12px" }}>Chaque page vue du site public, avec un cookie de visiteur (13 mois). Pas l&apos;appli ni les liens de suivi. <AudienceOptOut labelOff="Ne pas compter mes propres visites" labelOn="Vos visites ne sont pas comptées : les compter de nouveau" /></p>
      <div className="grid4" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        {tiles.map(([t, n, s]) => <div key={t} style={{ border: "1px solid var(--stroke, #E3D8C6)", borderRadius: 6, padding: 12 }}><p className="muted small" style={{ margin: 0 }}>{t}</p><div style={{ fontFamily: "var(--f-display)", fontSize: 30, fontWeight: 700 }}>{n}</div><p className="muted small" style={{ margin: 0 }}>{s}</p></div>)}
      </div>
      <p className="muted small" style={{ margin: "16px 0 6px" }}>Visiteurs par jour, 14 derniers jours</p>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 90 }} aria-label="Visiteurs par jour">
        {series.map((x) => (
          <div key={x.day} title={`${x.day.slice(8)}/${x.day.slice(5, 7)} : ${nb(x.v, "visiteur")}, ${nb(x.p, "page vue", "pages vues")}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
            <span className="small muted">{x.v || ""}</span>
            <div style={{ width: "100%", height: `${Math.max(2, (x.v / max) * 64)}px`, background: "var(--blue)", borderRadius: 3, opacity: x.v ? 1 : 0.25 }} />
            <span className="small muted">{x.day.slice(8)}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, marginTop: 16 }}>
        <div><p className="muted small" style={{ margin: "0 0 6px" }}>Pages les plus vues</p>
          {!pages.length ? <p className="muted small">Rien pour l&apos;instant.</p> : <table className="table"><tbody>{pages.map((r) => <tr key={r.k}><td>{PAGE_LABEL[r.k] || r.k}</td><td style={{ textAlign: "right" }}>{nb(r.p, "vue")} · {nb(r.n, "visiteur")}</td></tr>)}</tbody></table>}</div>
        <div><p className="muted small" style={{ margin: "0 0 6px" }}>Pages d&apos;arrivée</p>{list(entries, (k) => PAGE_LABEL[k] || k, "visite")}</div>
        <div><p className="muted small" style={{ margin: "0 0 6px" }}>D&apos;où ils viennent</p>{list(sources, (k) => k || "Accès direct / lien copié")}</div>
        <div><p className="muted small" style={{ margin: "0 0 6px" }}>Pays</p>{list(countries, country)}</div>
        <div><p className="muted small" style={{ margin: "0 0 6px" }}>Appareils</p>{list(devices, (k) => k ? k[0].toUpperCase() + k.slice(1) : "Inconnu")}</div>
        {campaigns.some((c) => c.k) && <div><p className="muted small" style={{ margin: "0 0 6px" }}>Campagnes (utm_campaign)</p>{list(campaigns.filter((c) => c.k), (k) => k)}</div>}
      </div>
    </div>
  );
}
