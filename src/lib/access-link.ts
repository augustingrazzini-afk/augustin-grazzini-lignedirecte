import { db } from "./db";
import { randomBytes } from "node:crypto";

/** Code d'un lien d'accès offert : long et aléatoire, impossible à deviner. */
export const newCode = () => randomBytes(18).toString("base64url");
const CODE = /^[A-Za-z0-9_-]{20,40}$/;

/** Lien encore utilisable (existe, ni utilisé ni révoqué), sinon null. */
export async function usableLink(code?: string | null) {
  if (!code || !CODE.test(code)) return null;
  const l = await db.accessLink.findUnique({ where: { code } });
  return l && !l.usedAt && !l.revokedAt ? l : null;
}
