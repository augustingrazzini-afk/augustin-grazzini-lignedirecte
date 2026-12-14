import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { runDigest } from "@/lib/digest";
import { runCallRecap, runSchedules } from "@/lib/recap";
import { weekdayParis } from "@/lib/format";

export const maxDuration = 300;

/** Chaque matin : récap des appels de la veille (tous les jours) ; en semaine, règles de relance + récap des relances. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || "";
  if (!secret || !safeEqual(req.headers.get("authorization") || "", `Bearer ${secret}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const recap = await runCallRecap().catch((e) => ({ error: String(e) }));
  const schedules = await runSchedules().catch((e) => ({ error: String(e) }));
  const digest = weekdayParis(new Date()) < 5 ? await runDigest() : "week-end";
  return NextResponse.json({ recap, schedules, digest });
}
