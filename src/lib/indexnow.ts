/**
 * Signale les pages publiques aux moteurs de recherche qui suivent IndexNow (Bing, Yandex, Seznam…), le lundi,
 * pour qu'ils viennent relire le site. La clé est publique par nature : elle est servie à la racine du site.
 */
const KEY = "e00a2c6049ddc22e6504345ece293e37";
const PAGES = ["", "/assistant", "/claude", "/inscription", "/cgv", "/confidentialite", "/mentions-legales"];

export async function pingIndexNow(now = new Date()) {
  if (process.env.NODE_ENV !== "production" || now.getUTCDay() !== 1) return null;
  const base = (process.env.APP_URL || "https://trustpipe.fr").replace(/\/$/, "");
  const host = new URL(base).host;
  const r = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: KEY, keyLocation: `${base}/${KEY}.txt`, urlList: PAGES.map((p) => base + (p || "/")) }),
    signal: AbortSignal.timeout(10_000),
  });
  return r.status;
}
