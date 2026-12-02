import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { listRows, prospectsCsv } from "@/lib/call-lists";

/** Fichier d'une liste envoyée : pour l'entreprise qui l'a envoyée et pour le commercial qui la reçoit, personne d'autre. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("Connexion requise", { status: 401 });
  const list = await db.callList.findUnique({ where: { id: (await params).id } });
  if (!list) return new Response("Introuvable", { status: 404 });
  const allowed = u.memberships.some((m) => m.orgId === list.orgId) || u.clientAccess.some((a) => a.clientId === list.clientId);
  if (!allowed) return new Response("Introuvable", { status: 404 });
  const file = `${list.name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "liste"}.csv`;
  return new Response(prospectsCsv(listRows(list.data)), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file)}`, "cache-control": "private, no-store" } });
}
