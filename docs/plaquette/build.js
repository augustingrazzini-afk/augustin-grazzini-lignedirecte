// Génère la plaquette LigneDirecte en PDF (8 pages, 16:9).
// Usage : NODE_PATH=$(npm root -g) node docs/plaquette/build.js ["Nom de la boîte"] [sortie.pdf]
// Sans nom de boîte : plaquette générale. Avec : la couverture indique « Préparé pour <boîte> ».
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const here = __dirname;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
(async () => {
  const client = process.argv[2] || '';
  const out = process.argv[3] || path.join(here, client ? `LigneDirecte x ${client}.pdf` : 'LigneDirecte - Plaquette.pdf');
  const img = pathToFileURL(path.join(here, '../../lignedirecte-site/img')).href;
  const fonts = pathToFileURL(path.join(here, 'fonts')).href;
  const line = client ? `Préparé pour ${esc(client)} · Augustin Grazzini, fondateur de LigneDirecte`
                      : 'Conseil en acquisition client B2B · Augustin Grazzini, fondateur';
  const html = fs.readFileSync(path.join(here, 'plaquette.html'), 'utf8')
    .split('{{IMG}}').join(img).split('{{FONTS}}').join(fonts).split('{{COVER_LINE}}').join(line);
  const tmp = path.join(here, '_rendu.html');
  fs.writeFileSync(tmp, html);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(pathToFileURL(tmp).href);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  const over = await p.evaluate(() => [...document.querySelectorAll('.pg')].map((s, i) => {
    const r = s.getBoundingClientRect(), inn = s.querySelector('.in');
    const bad = [...inn.querySelectorAll('*')].some(e => { const q = e.getBoundingClientRect(); return q.bottom > r.bottom - 60 || q.right > r.right - 40 || q.top < r.top + 30; });
    return bad ? i + 1 : 0;
  }).filter(Boolean));
  const broken = await p.evaluate(() => [...document.images].filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.src));
  await p.pdf({ path: out, width: '1280px', height: '720px', printBackground: true, preferCSSPageSize: true });
  await b.close();
  fs.unlinkSync(tmp);
  console.log('PDF :', out);
  console.log('Pages qui débordent :', over.length ? over.join(', ') : 'aucune');
  console.log('Images manquantes :', broken.length ? broken.join(', ') : 'aucune');
})();
