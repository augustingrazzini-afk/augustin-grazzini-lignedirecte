import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { bumpUsage } from "@/lib/usage";
import { db } from "@/lib/db";
import { COOKIE_MAX_AGE, OPTOUT_COOKIE, VISITOR_COOKIE, browserOf, clean, deviceOf, isMeasured, referrerOf } from "@/lib/audience";

/** Pages du compteur simple (affluence, tableau des inscriptions). */
const PAGES = new Set(["/", "/inscription", "/paiement", "/login", "/cgv", "/confidentialite", "/assistant", "/claude"]);
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|linkedinbot|headless|lighthouse/i;

/**
 * Mesure d'audience du site public, envoyée par le navigateur (AudienceBeacon) à chaque page vue.
 * Un cookie propre au site (tp_vid, identifiant aléatoire, 13 mois, jamais prolongé) reconnaît le visiteur d'une
 * visite à l'autre. Ni adresse IP, ni lien avec un compte. Refus : cookie tp_noaudience (page Confidentialité).
 */
export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") || "";
  if (BOT.test(ua)) return new NextResponse(null, { status: 204 });
  const cookie = req.headers.get("cookie") || "";
  if (cookie.includes(`${OPTOUT_COOKIE}=1`)) return new NextResponse(null, { status: 204 });
  const b = (await req.json().catch(() => null)) as { p?: string; r?: string; s?: string; u?: string; m?: string; c?: string; once?: boolean; first?: boolean } | null;
  const path = String(b?.p || "").split(/[?#]/)[0];
  if (!isMeasured(path)) return new NextResponse(null, { status: 204 });
  const res = new NextResponse(null, { status: 204 });

  let vid = /(?:^|;\s*)tp_vid=([a-z0-9]{16,40})/.exec(cookie)?.[1] || "";
  const isNew = !vid;
  if (isNew) {
    vid = randomBytes(12).toString("hex");
    res.cookies.set(VISITOR_COOKIE, vid, { maxAge: COOKIE_MAX_AGE, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", httpOnly: true });
  }
  const ref = referrerOf(String(b?.r || ""));
  const source = clean(b?.u, 60) || ref;
  await db.pageView.create({ data: {
    visitorId: vid, sessionId: clean(b?.s, 40), path: path.slice(0, 200), referrer: ref,
    source, medium: clean(b?.m, 60), campaign: clean(b?.c, 80),
    country: clean(req.headers.get("x-vercel-ip-country"), 2).toUpperCase(),
    device: deviceOf(ua), browser: browserOf(ua), newVisitor: isNew,
  } }).catch((e) => console.error("audience", e));

  // Compteur simple d'avant (inchangé) : une fois par page et par onglet.
  if (PAGES.has(path) && b?.once !== false) {
    await bumpUsage(`visit:${path}`);
    if (b?.first) await bumpUsage(`visitsrc:${source || "direct"}`);
  }
  return res;
}

/** Refus de la mesure d'audience : le cookie visiteur est effacé, un cookie de refus est posé (13 mois). */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(OPTOUT_COOKIE, "1", { maxAge: COOKIE_MAX_AGE, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  res.cookies.set(VISITOR_COOKIE, "", { maxAge: 0, path: "/" });
  return res;
}

/** Retour sur le refus : la mesure reprend (un nouvel identifiant sera tiré à la prochaine page). */
export async function PATCH() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(OPTOUT_COOKIE, "", { maxAge: 0, path: "/" });
  return res;
}
