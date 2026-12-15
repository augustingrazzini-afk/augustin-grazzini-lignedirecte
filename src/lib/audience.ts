/** Mesure d'audience du site public : règles partagées (navigateur et serveur). */
export const VISITOR_COOKIE = "tp_vid";
export const OPTOUT_COOKIE = "tp_noaudience";
/** 13 mois au plus (CNIL), sans prolongation automatique. */
export const COOKIE_MAX_AGE = 390 * 86400;
/** Données gardées 25 mois au plus (CNIL). */
export const KEEP_DAYS = 760;

/** Pages mesurées : tout le site public. Jamais l'appli, l'espace client, les liens de suivi ni les pages à jeton. */
export function isMeasured(path: string) {
  if (!path.startsWith("/") || path.length > 200) return false;
  return !/^\/(app|portal|suivi|oauth|api|reinitialiser|offert|onboarding|_next)(\/|$)/.test(path);
}

export function deviceOf(ua: string) {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return "tablette";
  if (/mobi|iphone|android/i.test(ua)) return "mobile";
  return "ordinateur";
}

export function browserOf(ua: string) {
  if (/edg\//i.test(ua)) return "Edge";
  if (/opr\/|opera/i.test(ua)) return "Opera";
  if (/samsungbrowser/i.test(ua)) return "Samsung";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/chrome|crios/i.test(ua)) return "Chrome";
  if (/safari/i.test(ua)) return "Safari";
  return "Autre";
}

/** Site de provenance lisible (nom de domaine seulement, jamais l'adresse complète). */
export function referrerOf(r: string) {
  let h = "";
  try { h = new URL(r).hostname.replace(/^www\./, "").slice(0, 60); } catch { return ""; }
  if (!h || h === "trustpipe.fr" || h.endsWith(".vercel.app")) return "";
  if (/googlequicksearchbox|^google\.|\.google\./.test(h)) return "google";
  if (/linkedin|^lnkd\.in$/.test(h)) return "linkedin";
  if (/facebook|^fb\.|instagram/.test(h)) return "facebook / instagram";
  if (/whatsapp/.test(h)) return "whatsapp";
  if (/bing\./.test(h)) return "bing";
  if (/chatgpt|openai/.test(h)) return "chatgpt";
  return h;
}

export const clean = (v: unknown, n = 80) => String(v ?? "").toLowerCase().replace(/[^a-z0-9._\- ]/g, "").trim().slice(0, n);
