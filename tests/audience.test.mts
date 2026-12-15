import { test, after } from "node:test";
import assert from "node:assert/strict";
const { isMeasured, deviceOf, referrerOf } = await import("../src/lib/audience.ts");
const { POST } = await import("../src/app/api/visit/route.ts");
const { db } = await import("../src/lib/db.ts");

after(async () => { await db.pageView.deleteMany({ where: { path: "/test-audience" } }); });

test("audience : site public mesuré, jamais l'appli ni les pages à jeton", () => {
  assert.equal(isMeasured("/"), true);
  assert.equal(isMeasured("/inscription"), true);
  for (const p of ["/app", "/app/calls", "/portal/x", "/suivi/abc", "/reinitialiser", "/api/visit"]) assert.equal(isMeasured(p), false, p);
  assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)"), "mobile");
  assert.equal(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64)"), "ordinateur");
  assert.equal(referrerOf("https://www.linkedin.com/feed/"), "linkedin");
  assert.equal(referrerOf("https://trustpipe.fr/cgv"), "");
});

const req = (body: object, cookie = "") => new Request("http://x/api/visit", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 (iPhone)", "x-vercel-ip-country": "fr", cookie } });

test("audience : cookie visiteur posé une fois, page vue gardée, refus respecté", async () => {
  const r1 = await POST(req({ p: "/test-audience", r: "https://www.google.com/", s: "sess1", u: "", once: false }));
  const set = r1.headers.get("set-cookie") || "";
  const vid = /tp_vid=([a-z0-9]+)/.exec(set)?.[1];
  assert.ok(vid, "cookie posé");
  assert.match(set, /Max-Age=33696000/);
  const r2 = await POST(req({ p: "/test-audience", s: "sess1", once: false }, `tp_vid=${vid}`));
  assert.equal(r2.headers.get("set-cookie"), null, "pas prolongé");
  await POST(req({ p: "/test-audience", s: "sess2", once: false }, `tp_vid=${vid}; tp_noaudience=1`));
  const rows = await db.pageView.findMany({ where: { path: "/test-audience" }, orderBy: { createdAt: "asc" } });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => [r.visitorId === vid, r.newVisitor, r.source, r.country, r.device]), [[true, true, "google", "FR", "mobile"], [true, false, "", "FR", "mobile"]]);
  await POST(req({ p: "/app/calls", s: "x" }));
  assert.equal(await db.pageView.count({ where: { path: "/app/calls" } }), 0);
});
