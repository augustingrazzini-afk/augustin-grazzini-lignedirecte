import { Btn } from "@/components/client/Btn";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgScope } from "@/lib/access";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import { SOURCE_LABEL } from "@/lib/providers";
import { addListRules, addRule, archiveClient, enableShareLink, deleteClient, deleteRule, disableShareLink, inviteClientUser, removeClientUser, saveOffer, updateRep } from "@/app/actions";
import { CopyButton } from "@/components/client/CallActions";
import { PageTop } from "@/components/Shell";
import { ActionForm } from "@/components/client/ActionForm";
import { AlertSettings } from "@/components/AlertSettings";
import { KIND_LABEL, membersAgg } from "@/components/views/Leaderboard";
import { toolLists } from "@/lib/sync";
import { CallLists } from "@/components/views/CallLists";
import { RecapSchedules } from "@/components/views/RecapSchedules";
import { nb } from "@/lib/format";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Uniquement un commercial de son propre espace : le nom ne sort jamais vers quelqu'un d'autre.
  const scope = await requireOrgScope();
  const c = await db.client.findFirst({ where: { id, orgId: scope.orgId }, select: { name: true } });
  return { title: c?.name || "Commercial" };
}

const FIELD: Record<string, string> = { rep: "Nom du commercial dans l'outil", list: "Liste (nom exact)", list_contains: "La liste contient", workspace: "Espace de l'outil (toutes ses listes)", campaign: "Campagne", tag: "Tag", number: "Numéro appelé", company: "Entreprise du prospect" };

/** Fiche d'un commercial suivi par la boîte : attribution de ses appels, invitation, outil branché. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const scope = await requireOrgScope();
  const rep = await db.client.findFirst({ where: { id: (await params).id, orgId: scope.orgId }, include: { rules: true, members: { include: { user: true } }, integrations: true, _count: { select: { calls: true } } } });
  if (!rep) notFound();
  const shareUrl = rep.shareToken ? `${process.env.APP_URL || ""}/suivi/${rep.shareToken}` : null;
  const [lists, names, fromTool, seenLists, allRules] = await Promise.all([
    db.call.groupBy({ by: ["provider", "listName"], where: { orgId: scope.orgId, clientId: null, NOT: { listName: "" } }, _count: true, orderBy: { _count: { listName: "desc" } }, take: 12 }),
    db.call.groupBy({ by: ["repName"], where: { orgId: scope.orgId, clientId: null, NOT: { repName: "" } }, _count: true, orderBy: { _count: { repName: "desc" } }, take: 12 }),
    toolLists(scope.orgId),
    db.call.groupBy({ by: ["listName"], where: { orgId: scope.orgId, NOT: { listName: "" }, startedAt: { gte: new Date(Date.now() - 90 * 864e5) } }, _count: true }),
    db.clientRule.findMany({ where: { orgId: scope.orgId, field: { in: ["list", "workspace"] } }, select: { field: true, value: true, client: { select: { id: true, name: true } } } }),
  ]);
  // Toutes les listes de l'outil (lues en direct), complétées par celles vues dans les appels : on peut en cocher à tout moment.
  const owner = new Map(allRules.filter((r) => r.field === "list").map((r) => [r.value.trim().toLowerCase(), r.client]));
  // Espace de l'outil : à qui il revient (règle, ou commercial du même nom, rangé automatiquement).
  const loose = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s_\-]+/g, " ");
  const repsAll = await db.client.findMany({ where: { orgId: scope.orgId }, select: { id: true, name: true, agency: true } });
  const wsOwner = (g: string) => allRules.find((r) => r.field === "workspace" && loose(r.value) === loose(g))?.client
    || repsAll.find((r) => loose(r.name) === loose(g) || (!!r.agency && loose(r.agency) === loose(g)));
  const callsOf = new Map(seenLists.map((l) => [l.listName.trim().toLowerCase(), l._count]));
  const pick = new Map<string, { name: string; group: string }>();
  for (const l of fromTool) pick.set(l.name.trim().toLowerCase(), { name: l.name, group: l.group || "" });
  for (const l of seenLists) if (!pick.has(l.listName.trim().toLowerCase())) pick.set(l.listName.trim().toLowerCase(), { name: l.listName, group: "" });
  const groups = new Map<string, { name: string; key: string }[]>();
  for (const [key, l] of [...pick.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, "fr"))) {
    const g = l.group || (fromTool.length ? "Autres listes" : "Listes vues dans vos appels");
    groups.set(g, [...(groups.get(g) || []), { name: l.name, key }]);
  }
  // Qui appelle pour ce commercial (les personnes d'une agence, par exemple), d'après leur nom dans l'outil d'appel.
  const team = (await db.call.groupBy({ by: ["repName"], where: { orgId: scope.orgId, clientId: rep.id, kind: { not: "meeting" }, NOT: { repName: "" } }, _count: { _all: true } })).length
    ? membersAgg((await db.$queryRaw<{ repName: string; total: number; connected: number; conv: number; rdv: number }[]>`
        SELECT "repName", count(*)::int AS total, (count(*) FILTER (WHERE connected))::int AS connected,
          (count(*) FILTER (WHERE connected AND "durationSec" >= 30))::int AS conv, (count(*) FILTER (WHERE "meetingBooked"))::int AS rdv
        FROM "Call" WHERE "orgId" = ${scope.orgId} AND "clientId" = ${rep.id} AND kind <> 'meeting' AND "repName" <> '' GROUP BY 1`)
        .map((r) => ({ ...r, clientId: rep.id, day: "", dow: 0, hour: 0, talk: 0, convSec: 0 })))
    : [];
  const joined = rep.members.some((m) => m.joinedAt);
  const status = rep.integrations.length ? `Outil branché : ${rep.integrations.map((i) => SOURCE_LABEL[i.provider] || i.label).join(", ")}` : joined ? "Connecté, outil pas encore branché" : rep.members.length ? "Invité, pas encore connecté" : "Pas encore invité";
  const memberState = (m: { joinedAt: Date | null; onboardedAt: Date | null }) => rep.integrations.length ? <span className="pill win">Outil branché</span> : m.joinedAt ? <span className="pill">Connecté · outil à brancher</span> : <span className="pill bad">Invité · pas encore connecté</span>;
  return (
    <>
      <PageTop title={rep.name} subtitle={`${[KIND_LABEL[rep.kind] || "Interne", rep.agency].filter(Boolean).join(" · ")} · ${fmt(rep._count.calls)} appels · ${status}`}>
        <Link className="btn primary" href={`/app?client=${rep.id}`}>Ses résultats</Link>
        <Link className="btn" href={`/app/calls?client=${rep.id}`}>Ses appels</Link>
      </PageTop>
      {(team.length > 1 || (rep.kind === "agence" && team.length > 0)) && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>{rep.kind === "agence" ? `Qui appelle chez ${rep.agency || rep.name}` : `Qui appelle pour ${rep.name}`}</h2>
          <p className="sub">{team.length} personne{team.length > 1 ? "s" : ""}, d&apos;après leur nom dans l&apos;outil d&apos;appel · classées par rendez-vous pris, depuis le début</p>
          <div className="lb">
            <div className="lb-row lb-team lb-h"><span>#</span><span>Personne</span><span>Appels</span><span>Décroché</span><span>Conversations</span><span>RDV</span></div>
            {team.map((m, i) => (
              <Link key={m.name} className="lb-row lb-team" href={`/app/calls?client=${rep.id}&q=${encodeURIComponent(m.name)}`}>
                <span className="lb-rank">{i + 1}</span><span className="lb-who"><b>{m.name}</b></span>
                <span>{fmt(m.total)}</span><span>{m.total ? Math.round((m.connected / m.total) * 100) : 0} %</span><span>{fmt(m.conv)}</span>
                <span className="lb-rdv"><b>{fmt(m.rdv)}</b><i style={{ width: `${(m.rdv / Math.max(1, team[0].rdv)) * 100}%` }} /></span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="grid g-2">
        <div className="stack">
          <div className="card"><h2>Inviter {rep.name}</h2><p className="sub">Il reçoit un lien de connexion par email et branche son outil d&apos;appel (Minari, Aircall, Ringover, lemlist…) en 2 minutes. Ses appels arrivent ensuite ici en direct. Dans son espace, il ne voit que ses propres appels.</p>
            {rep.members.length > 0 && <div className="list" style={{ marginBottom: 14 }}>{rep.members.map((m) => (
              <div key={m.id} className="item" style={{ gridTemplateColumns: "minmax(0,1fr) auto auto" }}><span className="who">{m.user.email}</span>{memberState(m)}
                <form action={removeClientUser}><input type="hidden" name="clientId" value={rep.id} /><input type="hidden" name="userId" value={m.userId} /><Btn className="btn sm danger" row>Retirer</Btn></form></div>
            ))}</div>}
            <ActionForm action={inviteClientUser} submit={rep.members.length ? "Inviter une autre adresse" : "Envoyer l'invitation"} hidden={{ clientId: rep.id }}><label className="full">Email<input className="input" type="email" name="email" required placeholder="prenom@exemple.fr" /></label></ActionForm>
          </div>
          <div className="card"><h2>Attribution automatique</h2><p className="sub">Utile si {rep.name} appelle depuis votre outil : un appel qui correspond à une de ces règles lui est attribué. Les appels de l&apos;outil qu&apos;il branche lui-même lui reviennent d&apos;office.</p>
            {rep.rules.length ? <div className="list">{rep.rules.map((r) => (
              <div key={r.id} className="item" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <span className="who">{FIELD[r.field] || r.field} {r.field === "list_contains" ? "" : "= "}« {r.value} »{r.provider && <span> · {SOURCE_LABEL[r.provider]}</span>}</span>
                <form action={deleteRule}><input type="hidden" name="ruleId" value={r.id} /><input type="hidden" name="clientId" value={rep.id} /><Btn className="btn sm danger" row>Retirer</Btn></form>
              </div>
            ))}</div> : <p className="muted">Aucune règle : attribuez les appels depuis leur fiche, ou ajoutez une règle.</p>}
            {pick.size > 0 && <details className="pick-lists" open>
              <summary><b>Choisir des listes de votre outil</b> <span className="muted small">({nb(pick.size, "liste")})</span></summary>
              <ActionForm action={addListRules} submit="Attribuer les listes cochées" hidden={{ clientId: rep.id }}>
                <div className="full pick-groups">{[...groups.entries()].map(([g, ls]) => (
                  <fieldset key={g}><legend>{g}</legend>
                    {pick.size && fromTool.some((t) => t.group === g) && (() => { const o = wsOwner(g), mine = o?.id === rep.id; return (
                      <label className={`ws${mine ? " on" : ""}`}><input type="checkbox" name="workspace" value={g} defaultChecked={mine} disabled={mine} />
                        <span><b>Tout l&apos;espace {g}</b><small> · toutes ses listes, actuelles et futures, automatiquement{mine ? " · déjà chez " + rep.name : o ? ` · chez ${o.name}` : ""}</small></span></label>); })()}
                    {ls.map((l) => {
                    const o = owner.get(l.key), mine = o?.id === rep.id, n = callsOf.get(l.key) || 0;
                    return <label key={l.key} className={mine ? "on" : ""}><input type="checkbox" name="list" value={l.name} defaultChecked={mine} disabled={mine} />
                      <span>{l.name}<small>{mine ? " · déjà chez " + rep.name : o ? ` · chez ${o.name}` : ""}{n ? ` · ${nb(n, "appel")}` : ""}</small></span></label>;
                  })}</fieldset>))}</div>
              </ActionForm>
            </details>}
            <div style={{ marginTop: 14 }}><p className="muted small" style={{ margin: "0 0 6px" }}>Ou une règle plus large, qui marchera aussi pour les prochaines listes :</p><ActionForm action={addRule} submit="Ajouter la règle" hidden={{ clientId: rep.id }}>
              <label>Critère<select className="select" name="field">{Object.entries(FIELD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label>Source<select className="select" name="provider"><option value="">Toutes</option>{Object.entries(SOURCE_LABEL).filter(([k]) => !["csv", "manual"].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="full">Valeur <span className="muted small">(pour « La liste contient », un mot suffit : ex. le nom du client)</span><input className="input" name="value" required list="vals" placeholder={`ex. ${rep.name}`} /></label>
              <datalist id="vals">{names.map((n) => <option key={n.repName} value={n.repName} />)}{lists.map((l) => <option key={l.provider + l.listName} value={l.listName} />)}</datalist>
            </ActionForm></div>
            {names.length > 0 && <p className="muted small" style={{ margin: "10px 0 0" }}>Commerciaux vus dans les appels non attribués : {names.map((n) => `${n.repName} (${n._count})`).join(", ")}</p>}
            {lists.length > 0 && <p className="muted small" style={{ margin: "6px 0 0" }}>Listes non attribuées : {lists.map((l) => `${l.listName} (${l._count})`).join(", ")}</p>}
          </div>
        </div>
        <div className="stack">
          <CallLists clientId={rep.id} repName={rep.name} canSend />
          <RecapSchedules clientId={rep.id} clientName={rep.publicName || rep.name} />
          <div className="card share-card"><h2>Lien de suivi client</h2>
            <p className="sub">Un lien à envoyer à votre client (ou à un prospect) : il suit en direct les appels, les conversations et les rendez-vous de {rep.name}, sans compte et sans mot de passe. Lecture seule : il ne peut rien modifier.</p>
            {shareUrl ? <>
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <input className="input" readOnly value={shareUrl} style={{ flex: "1 1 260px", minWidth: 0, fontFamily: "var(--f-mono)", fontSize: 13 }} />
                <CopyButton text={shareUrl} label="Copier le lien" />
                <a className="btn sm" href={shareUrl} target="_blank" rel="noopener noreferrer">Voir comme le client</a>
              </div>
              <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                <form action={enableShareLink}><input type="hidden" name="clientId" value={rep.id} /><Btn className="btn sm">Nouveau lien (l&apos;ancien ne marche plus)</Btn></form>
                <form action={disableShareLink}><input type="hidden" name="clientId" value={rep.id} /><Btn className="btn sm danger">Désactiver</Btn></form>
              </div>
            </> : <form action={enableShareLink}><input type="hidden" name="clientId" value={rep.id} /><Btn className="btn primary">Créer le lien de suivi</Btn></form>}
          </div>
          <div className="card"><h2>Fiche</h2>
            <ActionForm action={updateRep} submit="Enregistrer" hidden={{ clientId: rep.id }}>
              <label>Nom<input className="input" name="name" required defaultValue={rep.name} /></label>
              <label>Statut<select className="select" name="kind" defaultValue={rep.kind}><option value="interne">Interne (salarié)</option><option value="freelance">Freelance</option><option value="agence">Agence de prospection</option></select></label>
              <label className="full">Société <span className="muted small">(freelance ou agence)</span><input className="input" name="agency" defaultValue={rep.agency} /></label>
              <label className="full">Nom affiché au client <span className="muted small">(sur le lien de suivi ; vide = le nom ci-dessus)</span><input className="input" name="publicName" defaultValue={rep.publicName} placeholder={rep.name} /></label>
            </ActionForm>
          </div>
          <div className="card"><h2>Ce qu&apos;il vend</h2><p className="sub">Facultatif, si {rep.name} vend une offre différente de la vôtre : l&apos;IA s&apos;en sert pour ses briefs et l&apos;assistant.</p>
            <ActionForm action={saveOffer} submit="Enregistrer" hidden={{ clientId: rep.id }}><textarea className="input full" name="offer" rows={3} defaultValue={rep.offer} /></ActionForm>
          </div>
          <AlertSettings digest={false} slack={rep.slackWebhook} clientId={rep.id} canSlack recap={rep.recapEmails} />
          {scope.role === "owner" && <div className="card"><h2>Archiver ou retirer</h2><p className="sub">Brouillon : la fiche disparaît des écrans, tout est gardé (appels, règles, accès) et se restaure en un clic. Retirer : ses appels restent, non attribués, et son accès est supprimé.</p>
            <form action={archiveClient}><input type="hidden" name="clientId" value={rep.id} />{rep.archivedAt && <input type="hidden" name="restore" value="1" />}<Btn className="btn">{rep.archivedAt ? "Restaurer" : "Mettre dans l'espace brouillon"}</Btn></form><form action={deleteClient}><input type="hidden" name="clientId" value={rep.id} /><Btn className="btn danger">Retirer {rep.name}</Btn></form></div>}
        </div>
      </div>
    </>
  );
}
