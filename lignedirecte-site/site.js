/* LigneDirecte : animations du site (démonstration en direct, chiffres, cartes, apparitions). Aucune donnée réelle. */
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };
  var y = $("y"); if (y) y.textContent = new Date().getFullYear();

  // Barre de progression de lecture : « la ligne » en haut de page.
  var prog = $("prog"), fx = [];
  function onScroll() {
    var max = document.documentElement.scrollHeight - innerHeight, p = max > 0 ? Math.min(1, scrollY / max) : 0;
    if (prog) prog.style.setProperty("--p", p);
    for (var q = 0; q < fx.length; q++) fx[q]();
  }
  addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll);

  var fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  function prg(el) { var r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - innerHeight))); }

  // Manifeste : les mots s'allument un à un pendant qu'on descend.
  var mani = $("mani");
  if (mani) {
    var ws = mani.querySelectorAll("p span");
    if (reduce) ws.forEach(function (w) { w.classList.add("lit"); });
    else fx.push(function () {
      var r = mani.getBoundingClientRect(), p = Math.max(0, Math.min(1, (innerHeight * .7 - r.top) / Math.max(1, r.height - innerHeight * .55))), n = Math.round(p * ws.length);
      for (var k = 0; k < ws.length; k++) ws[k].classList.toggle("lit", k < n);
    });
  }

  // Méthode : la section se fige et les cinq étapes défilent à l'horizontale.
  var hpin = $("hpin"), hsteps = $("hsteps"), hfill = $("hfill");
  if (hpin && hsteps) {
    var cards = hsteps.children;
    fx.push(function () {
      if (innerWidth < 1021 || reduce) { hsteps.style.transform = ""; return; }
      var p = prg(hpin), shift = Math.max(0, hsteps.scrollWidth - innerWidth);
      hsteps.style.transform = "translate3d(" + (-p * shift) + "px,0,0)";
      if (hfill) hfill.style.transform = "scaleX(" + p + ")";
      var act = Math.min(cards.length - 1, Math.floor(p * cards.length * .999));
      for (var k = 0; k < cards.length; k++) cards[k].classList.toggle("on", k === act);
    });
    if (innerWidth < 1021 || reduce) cards[3].classList.add("on");
  }

  // Bandeau géant : deux lignes en sens opposés, qui accélèrent avec le défilement.
  var gq = $("giantq");
  if (gq && !reduce) {
    gq.classList.add("js");
    var runs = gq.querySelectorAll(".run"), off = 0, lastY = scrollY, vel = 0;
    (function loop() {
      var dy = scrollY - lastY; lastY = scrollY; vel += (dy - vel) * .1; off += .6 + Math.abs(vel) * .5;
      for (var k = 0; k < runs.length; k++) { var half = runs[k].scrollWidth / 2, x = off * (k ? .8 : 1) % half; runs[k].style.transform = "translate3d(" + (k ? x - half : -x) + "px,0,0) skewX(" + Math.max(-8, Math.min(8, vel * (k ? .25 : -.25))) + "deg)"; }
      requestAnimationFrame(loop);
    })();
  }

  // Titres : chaque titre se dévoile en montant derrière un masque.
  document.querySelectorAll("section h2, .wordmark").forEach(function (t) { t.classList.add("rvh"); });

  // Curseur : le point bleu du logo suit la souris et annonce l'action.
  var dot = $("cur");
  if (dot && fine && !reduce) {
    document.documentElement.classList.add("has-dot");
    var cx = innerWidth / 2, cy = innerHeight / 2, tx = cx, ty = cy, lab = dot.firstChild;
    addEventListener("pointermove", function (e) { tx = e.clientX; ty = e.clientY; dot.classList.add("on"); });
    document.addEventListener("pointerleave", function () { dot.classList.remove("on"); });
    document.addEventListener("pointerover", function (e) {
      var t = e.target.closest ? e.target.closest("[data-dot], a, button, summary") : null;
      dot.classList.toggle("big", !!(t && t.hasAttribute("data-dot"))); dot.classList.toggle("link", !!(t && !t.hasAttribute("data-dot")));
      lab.textContent = t && t.hasAttribute("data-dot") ? t.getAttribute("data-dot") : "";
    });
    (function follow() { cx += (tx - cx) * .2; cy += (ty - cy) * .2; dot.style.transform = "translate3d(" + cx + "px," + cy + "px,0)"; requestAnimationFrame(follow); })();
    // Boutons aimantés
    document.querySelectorAll(".hero .btn, .final .btn, .top .btn").forEach(function (b) {
      b.addEventListener("pointermove", function (e) { var r = b.getBoundingClientRect(); b.style.transform = "translate(" + (e.clientX - r.left - r.width / 2) * .22 + "px," + (e.clientY - r.top - r.height / 2) * .3 + "px)"; });
      b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    });
  }
  onScroll();

  // Objections : le visiteur joue le prospect, nous répondons en direct.
  (function () {
    var duel = $("duel"), src = $("objdata"); if (!duel || !src) return;
    var O = JSON.parse(src.textContent), thread = $("duthread"), fill = $("dufill"), pct = $("dupct"), tm = $("dutm"), eq = $("dueq");
    var btns = duel.querySelectorAll(".ob"), busy = false, done = 0, sec = 0, clock = null;
    function add(cls, htmlText) { var p = document.createElement("p"); p.className = cls; p.innerHTML = htmlText; thread.appendChild(p); thread.scrollTop = thread.scrollHeight; return p; }
    function pause(ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); }
    async function play(i) {
      if (busy || btns[i].classList.contains("done")) return; busy = true; duel.classList.add("busy");
      if (!clock) clock = setInterval(function () { sec++; tm.textContent = String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0"); }, 1000);
      btns[i].classList.add("done");
      var q = add("msg you", ""); q.textContent = "« " + O[i].q + " »";
      await pause(450);
      var dots = add("msg us typing", "<i></i><i></i><i></i>"); eq.classList.add("on");
      await pause(900);
      dots.className = "msg us"; dots.innerHTML = "";
      var plain = O[i].r.replace(/<[^>]+>/g, "");
      if (reduce) dots.innerHTML = "« " + O[i].r + " »";
      else {
        for (var c = 1; c <= plain.length; c++) { dots.textContent = "« " + plain.slice(0, c); thread.scrollTop = thread.scrollHeight; await pause(c % 3 ? 16 : 22); }
        dots.innerHTML = "« " + O[i].r + " »";
      }
      if (O[i].a) { await pause(350); var n = add("sys", ""); n.textContent = O[i].a; }
      eq.classList.remove("on");
      done++; var v = Math.round(done / O.length * 100); fill.style.transform = "scaleX(" + done / O.length + ")"; pct.textContent = v + " %";
      if (done === O.length) {
        await pause(500); clearInterval(clock);
        var w = add("win", "<b>Rendez-vous posé.</b> Vous aviez sept objections. Nous avions sept questions.<br><button type=\"button\">Rejouer</button>");
        duel.classList.add("won");
        w.querySelector("button").addEventListener("click", function () {
          thread.innerHTML = '<p class="sys">Le téléphone sonne. Vous décrochez. À vous de nous faire raccrocher.</p>';
          btns.forEach(function (b) { b.classList.remove("done"); }); done = 0; sec = 0; clock = null; tm.textContent = "00:00";
          fill.style.transform = "scaleX(0)"; pct.textContent = "0 %"; duel.classList.remove("won");
        });
      }
      busy = false; duel.classList.remove("busy");
    }
    btns.forEach(function (b, i) { b.addEventListener("click", function () { play(i); }); });
    // À l'arrivée sur la section, la première objection part toute seule pour montrer le principe.
    if ("IntersectionObserver" in window) { var o = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { o.disconnect(); setTimeout(function () { if (!done) play(0); }, 900); } }, { threshold: .45 }); o.observe(duel); }
  })();

  // Halo qui suit la souris sur les cartes claires.
  document.querySelectorAll(".card:not(.yes), .stat, .step:not(.on), .tl:not(.on), .tp-list li, .faq details").forEach(function (c) {
    c.classList.add("spot");
    c.addEventListener("pointermove", function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });

  // La capture Trustpipe s'incline légèrement sous la souris.
  var tilt = document.querySelector("#suivi .shot");
  if (tilt && !reduce && matchMedia("(hover: hover)").matches) {
    tilt.addEventListener("pointermove", function (e) {
      var r = tilt.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, yy = (e.clientY - r.top) / r.height - .5;
      tilt.style.transform = "perspective(1200px) rotateY(" + (x * 7) + "deg) rotateX(" + (-yy * 7) + "deg)";
    });
    tilt.addEventListener("pointerleave", function () { tilt.style.transform = ""; });
  }

  // Chiffres qui montent de 0 à leur valeur.
  function countUp(el) {
    var to = +el.getAttribute("data-count"), t0 = performance.now();
    if (reduce) { el.textContent = to; return; }
    (function step(t) {
      var p = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(to * e);
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  // Apparitions au défilement.
  var els = document.querySelectorAll(".rv, .rvh, [data-count]");
  if (!("IntersectionObserver" in window)) { els.forEach(function (e) { e.classList.add("in"); }); }
  else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add("in"); io.unobserve(en.target);
        if (en.target.hasAttribute("data-count")) countUp(en.target);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  // ===== La carte : la France en points, vue en 3D, et nos appels qui partent de Marseille =====
  (function () {
    var cv = $("map"), hero = $("hero"); if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d"), W = 0, H = 0, dpr = 1;
    var FR = [[2.5,51.1],[4.2,49.95],[5.9,49.5],[8.2,49.0],[7.6,47.6],[7.0,47.4],[6.1,46.6],[6.2,46.2],[7.0,45.9],[7.1,45.2],[6.6,44.9],[7.0,44.2],[7.7,43.8],[7.4,43.7],[6.6,43.1],[5.4,43.2],[4.8,43.35],[4.1,43.5],[3.5,43.3],[3.0,42.9],[3.2,42.4],[1.7,42.5],[0.7,42.7],[-0.6,42.9],[-1.8,43.4],[-1.4,44.6],[-1.1,45.5],[-1.2,46.2],[-2.2,46.9],[-2.5,47.3],[-3.6,47.8],[-4.6,48.0],[-4.8,48.4],[-3.9,48.7],[-3.0,48.8],[-2.0,48.65],[-1.6,48.65],[-1.6,49.2],[-1.9,49.7],[-1.2,49.4],[-0.2,49.3],[0.1,49.5],[1.2,50.0],[1.6,50.3],[1.6,50.9]];
    var CO = [[9.35,43.0],[9.55,42.2],[9.2,41.4],[8.6,41.9],[8.6,42.4],[9.0,42.75]];
    var CITY = [["Paris",2.35,48.86],["Lyon",4.84,45.76],["Lille",3.06,50.63],["Nantes",-1.55,47.22],["Bordeaux",-0.58,44.84],["Toulouse",1.44,43.6],["Strasbourg",7.75,48.58],["Rennes",-1.68,48.11],["Nice",7.26,43.7],["Bruxelles",4.35,50.85],["Dijon",5.04,47.32],["Clermont-Ferrand",3.08,45.78]];
    var HOME = [5.37, 43.3], K = Math.cos(46.5 * Math.PI / 180);
    function xy(lon, lat) { return [(lon - 2.3) * K, -(lat - 46.4)]; }
    function inside(p, poly) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
    var dots = [], home = xy(HOME[0], HOME[1]);
    for (var lat = 41.3; lat <= 51.2; lat += .17) for (var lon = -5; lon <= 9.7; lon += .25) {
      var q = [lon + ((Math.round(lat / .17) % 2) ? .125 : 0), lat];
      if (inside(q, FR) || inside(q, CO)) { var p = xy(q[0], q[1]); dots.push([p[0], p[1], Math.hypot(p[0] - home[0], p[1] - home[1])]); }
    }
    var cities = CITY.map(function (c) { var p = xy(c[1], c[2]); return { n: c[0], x: p[0], y: p[1], hit: -9 }; });
    var rz = -.16, trz = -.16, tilt = .8, ttilt = .8, arcs = [], last = 0, nxt = 0, seen = true;
    function size() { var r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); addEventListener("resize", size); if (window.ResizeObserver) new ResizeObserver(size).observe(cv);
    function proj(x, y, h) {
      var c = Math.cos(rz), s = Math.sin(rz), X = x * c - y * s, Y = x * s + y * c, ct = Math.cos(tilt), st = Math.sin(tilt);
      var yy = Y * ct - h * st, zz = Y * st + h * ct, f = 15 / (15 - zz * .9), S = Math.min(W / 11.2, H / 8.4);
      return [W * .52 + X * f * S, H * .54 + yy * f * S, f * Math.min(1, S / 62)];
    }
    if (hero && !reduce) hero.addEventListener("pointermove", function (e) { var r = hero.getBoundingClientRect(); trz = -.16 + ((e.clientX - r.left) / r.width - .5) * .45; ttilt = .8 - ((e.clientY - r.top) / r.height - .5) * .25; });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; }).observe(cv);
    function pill(x, y, text, a, green) {
      ctx.font = "600 12px Geist, system-ui, sans-serif"; var w = ctx.measureText(text).width + 22;
      ctx.globalAlpha = a; ctx.fillStyle = green ? "#12B76A" : "#0A1230"; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 13, w, 26, 13); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x, y + .5); ctx.globalAlpha = 1;
    }
    function draw(now) {
      requestAnimationFrame(draw); if (!seen || document.hidden || !W) return;
      var t = now / 1000; rz += (trz + Math.sin(t * .25) * .06 - rz) * .05; tilt += (ttilt - tilt) * .05;
      ctx.clearRect(0, 0, W, H);
      // les points de la carte, balayés par une onde qui part de Marseille
      var wave = (t * 2.2) % 13;
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i], p = proj(d[0], d[1], 0), g = Math.max(0, 1 - Math.abs(d[2] - wave) / 1.1);
        ctx.fillStyle = g > .05 ? "rgba(45,91,255," + (.3 + g * .7) + ")" : "rgba(72,62,52,.34)";
        ctx.beginPath(); ctx.arc(p[0], p[1], (1.35 + g * 1.2) * p[2], 0, 6.283); ctx.fill();
      }
      // nouveaux appels
      if (!reduce && t > nxt) { var c = cities[(last = (last + 1 + (Math.random() * 3 | 0)) % cities.length)]; arcs.push({ c: c, t0: t, d: Math.hypot(c.x - home[0], c.y - home[1]) }); nxt = t + .75 + Math.random() * .6; }
      // les arcs lumineux
      ctx.lineCap = "round";
      for (var k = arcs.length - 1; k >= 0; k--) {
        var a = arcs[k], dur = .9 + a.d * .16, u = (t - a.t0) / dur, fade = u > 1 ? Math.max(0, 1 - (u - 1) * 1.4) : 1;
        if (u > 1 && a.c.hit < a.t0) a.c.hit = t;
        if (fade <= 0) { arcs.splice(k, 1); continue; }
        var end = Math.min(1, u), N = 34, prev = null;
        for (var s = 0; s <= N; s++) {
          var v = end * s / N, q = proj(home[0] + (a.c.x - home[0]) * v, home[1] + (a.c.y - home[1]) * v, Math.sin(Math.PI * v) * a.d * .42);
          if (prev) { ctx.strokeStyle = "rgba(45,91,255," + (fade * (.1 + .9 * Math.pow(s / N, 2.2))) + ")"; ctx.lineWidth = 1 + 1.6 * s / N; ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
          prev = q;
        }
        if (u <= 1) { ctx.shadowColor = "#2D5BFF"; ctx.shadowBlur = 16; ctx.fillStyle = "#2D5BFF"; ctx.beginPath(); ctx.arc(prev[0], prev[1], 3.2, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0; }
      }
      // les villes
      for (var m = 0; m < cities.length; m++) {
        var ci = cities[m], pc = proj(ci.x, ci.y, 0), since = t - ci.hit;
        ctx.fillStyle = "#0A1230"; ctx.beginPath(); ctx.arc(pc[0], pc[1], 2.8 * pc[2], 0, 6.283); ctx.fill();
        if (since >= 0 && since < 2.6) {
          var r1 = since / 1.1; if (r1 < 1) { ctx.strokeStyle = "rgba(18,183,106," + (1 - r1) + ")"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(pc[0], pc[1], 26 * r1 * pc[2], 26 * r1 * pc[2] * Math.cos(tilt), 0, 0, 6.283); ctx.stroke(); }
          var al = Math.min(1, since * 5) * Math.min(1, (2.6 - since) * 2.5), up = proj(ci.x, ci.y, .55 + Math.min(1, since * 3) * .25);
          ctx.strokeStyle = "rgba(18,183,106," + al * .8 + ")"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pc[0], pc[1]); ctx.lineTo(up[0], up[1] + 13); ctx.stroke();
          pill(up[0], up[1], (window.NOEL ? "🎁 " : "") + "RDV posé · " + ci.n, al, true);
        }
      }
      // Marseille : d'où nous appelons
      var hp = proj(home[0], home[1], 0), pu = (t * .8) % 1;
      ctx.strokeStyle = "rgba(45,91,255," + (1 - pu) + ")"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(hp[0], hp[1], 34 * pu, 34 * pu * Math.cos(tilt), 0, 0, 6.283); ctx.stroke();
      ctx.shadowColor = "#2D5BFF"; ctx.shadowBlur = 26; ctx.fillStyle = "#2D5BFF"; ctx.beginPath(); ctx.arc(hp[0], hp[1], 8, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(hp[0], hp[1], 3, 0, 6.283); ctx.fill();
      pill(hp[0], hp[1] + 30, "LigneDirecte", 1, false);
    }
    requestAnimationFrame(draw);
    if (reduce) { cities[0].hit = cities[1].hit = performance.now() / 1000 - 1; }
  })();

  // ===== La scène : nous appelons un décideur, la voix passe sur la ligne, le rendez-vous part dans l'agenda =====
  var sc = $("scene"); if (!sc) return;
  var svg = $("scsvg"), beam = $("scbeam"), glow = $("scglow"), decoys = $("scdecoys"), orb = $("scorb"), cap = $("sccap"),
      box = $("scbubs"), list = $("sclist"), cnt = $("scn"), callsEl = $("sccalls");
  var P = [
    ["CM", "Claire Martin", "DAF · Industrie"], ["JR", "Julien Roche", "DSI · Logistique"], ["NB", "Nadia Benali", "CEO · Éditeur SaaS"],
    ["ML", "Marc Lefèvre", "Dir. des opérations"], ["SD", "Sophie Durand", "Dir. des achats"], ["TP", "Thomas Petit", "DG · ETI industrielle"],
    ["LG", "Laura Garcia", "Dir. commerciale"], ["AB", "Antoine Bernard", "CFO · Services"]
  ];
  var POS_D = [[6, 21], [30, 14], [49, 19], [51, 48], [49, 80], [29, 89], [6, 80], [3, 50]], ORB_D = [32, 51];
  var POS_M = [[15, 15], [50, 12], [85, 15], [90, 35], [84, 56], [16, 56], [10, 35], [50, 60]], ORB_M = [50, 34];
  var TALK = [
    ["Allez-y, je vous écoute.", "Jeudi 10 h, parfait."], ["Justement, c'est un vrai sujet.", "Mardi 14 h 30, c'est noté."],
    ["Bon… je vous donne un quart d'heure.", "Vendredi 11 h, entendu."], ["Envoyez-moi un mail ? (rires) D'accord.", "Mercredi 16 h, ça marche."]
  ];
  var WHEN = ["Jeu. 10:00", "Mar. 14:30", "Ven. 11:00", "Mer. 16:00", "Lun. 09:15", "Jeu. 15:00"];
  var ST = { ring: "Sonne…", talk: "En ligne", won: "RDV posé", vm: "Messagerie" };
  var mobile = function () { return sc.clientWidth < 700; };

  var bubs = P.map(function (p) {
    var b = document.createElement("div"); b.className = "bub2";
    b.innerHTML = '<span class="av"></span><span class="tx"><b></b><span></span></span><em></em>';
    b.children[0].textContent = p[0]; b.querySelector("b").textContent = p[1]; b.querySelector(".tx span").textContent = p[2];
    box.appendChild(b); return b;
  });
  function place() {
    var m = mobile(), pos = m ? POS_M : POS_D, o = m ? ORB_M : ORB_D;
    bubs.forEach(function (b, k) { b.style.left = pos[k][0] + "%"; b.style.top = pos[k][1] + "%"; b.style.animationDelay = (-k * 0.9) + "s"; });
    orb.style.left = o[0] + "%"; orb.style.top = o[1] + "%";
    svg.setAttribute("viewBox", "0 0 " + sc.clientWidth + " " + sc.clientHeight);
  }
  place(); addEventListener("resize", place);

  function center(el) { var r = el.getBoundingClientRect(), s = sc.getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2]; }
  function ends(k) { // de bord de l'orbe au bord de l'avatar
    var a = center(orb), b = center(bubs[k].firstChild), dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, ro = orb.offsetWidth / 2 + 6, rb = bubs[k].firstChild.offsetWidth / 2 + 5;
    return { x1: a[0] + dx / d * ro, y1: a[1] + dy / d * ro, x2: b[0] - dx / d * rb, y2: b[1] - dy / d * rb, nx: -dy / d, ny: dx / d, len: d - ro - rb };
  }
  // La ligne : droite pendant la sonnerie, puis elle ondule comme une voix pendant la conversation.
  function wavePath(e, t, amp, upto) {
    var n = 48, d = "", lim = Math.round(n * upto);
    for (var q = 0; q <= lim; q++) {
      var u = q / n, env = Math.sin(Math.PI * u), o = amp * env * (Math.sin(u * 26 - t * 9) * .6 + Math.sin(u * 11 + t * 5) * .4);
      d += (q ? "L" : "M") + (e.x1 + (e.x2 - e.x1) * u + e.nx * o).toFixed(1) + " " + (e.y1 + (e.y2 - e.y1) * u + e.ny * o).toFixed(1);
    }
    return d;
  }
  var cur = null; // état de la ligne en cours
  function frame(now) {
    if (cur) {
      var e = ends(cur.k), t = now / 1000;
      cur.grow += (1 - cur.grow) * .12; cur.amp += (cur.target - cur.amp) * .08;
      var d = wavePath(e, t, cur.amp, cur.grow);
      beam.setAttribute("d", d); glow.setAttribute("d", d);
    }
    requestAnimationFrame(frame);
  }
  function setB(k, s) { var b = bubs[k]; b.className = "bub2" + (s ? " s-" + s : ""); b.lastChild.textContent = s ? ST[s] : ""; }
  function say(who, text) { cap.innerHTML = "<span></span><p></p>"; cap.firstChild.textContent = who; cap.lastChild.textContent = "« " + text + " »"; cap.className = "caption on"; }
  function addItem(p, when) {
    var li = document.createElement("li"); li.innerHTML = "<i></i><span><b></b><span></span></span>";
    li.querySelector("b").textContent = when + " · " + p[1]; li.querySelector("span span").textContent = p[2];
    list.insertBefore(li, list.firstChild); while (list.children.length > 4) list.removeChild(list.lastChild);
  }

  if (reduce) { // image fixe
    cur = { k: 3, grow: 1, amp: 6, target: 6 }; var e0 = ends(3), d0 = wavePath(e0, 0, 6, 1); beam.setAttribute("d", d0); glow.setAttribute("d", d0);
    setB(3, "talk"); say("Marc Lefèvre", TALK[0][0]); addItem(P[0], WHEN[0]); addItem(P[1], WHEN[1]); cnt.textContent = "2"; cur = null; return;
  }
  requestAnimationFrame(frame);

  var visible = true, n = 0, total = 0, nCalls = 128;
  if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(sc);
  function wait(ms) { return new Promise(function (res) { (function tick() { (visible && !document.hidden) ? setTimeout(res, ms) : setTimeout(tick, 400); })(); }); }
  var ORDER = [3, 0, 5, 2, 7, 4, 1, 6];

  async function cycle() {
    var k = ORDER[n % ORDER.length], p = P[k], talk = TALK[n % TALK.length], when = WHEN[n % WHEN.length];
    // deux autres lignes partent en même temps et tombent sur messagerie
    var others = [ORDER[(n + 3) % 8], ORDER[(n + 5) % 8]];
    decoys.innerHTML = "";
    others.forEach(function (o) {
      var e = ends(o), l = document.createElementNS("http://www.w3.org/2000/svg", "line");
      l.setAttribute("x1", e.x1); l.setAttribute("y1", e.y1); l.setAttribute("x2", e.x2); l.setAttribute("y2", e.y2);
      l.style.strokeDasharray = e.len; l.style.strokeDashoffset = e.len; decoys.appendChild(l);
      requestAnimationFrame(function () { l.style.strokeDashoffset = 0; }); setB(o, "ring");
    });
    orb.classList.add("on"); nCalls += 3; callsEl.textContent = nCalls;
    beam.setAttribute("class", ""); glow.setAttribute("class", "");
    cur = { k: k, grow: 0, amp: 0, target: 0 }; setB(k, "ring");
    await wait(1300);
    others.forEach(function (o) { setB(o, "vm"); }); decoys.setAttribute("class", "out");
    await wait(500);
    setB(k, "talk"); cur.target = mobile() ? 6 : 9;
    await wait(500); say(p[1], talk[0]);
    await wait(2100); say("Nous", talk[1]);
    await wait(1900);
    // rendez-vous posé : la ligne passe au vert, le billet s'envole vers l'agenda
    cur.target = 0; setB(k, "won"); beam.setAttribute("class", "won"); glow.setAttribute("class", "won"); cap.className = "caption";
    others.forEach(function (o) { setB(o, ""); }); decoys.innerHTML = ""; decoys.setAttribute("class", "");
    var a = center(bubs[k].firstChild), s = sc.getBoundingClientRect(), lr = list.getBoundingClientRect(),
        tx = lr.left - s.left + 24, ty = lr.top - s.top + 20;
    var tk = document.createElement("div"); tk.className = "ticket"; tk.textContent = when; tk.style.left = a[0] + "px"; tk.style.top = a[1] + "px"; sc.appendChild(tk);
    var fly = tk.animate([
      { transform: "translate(-50%,-50%) scale(.4)", opacity: 0 },
      { transform: "translate(-50%,-50%) scale(1.1)", opacity: 1, offset: .18 },
      { transform: "translate(calc(-50% + " + (tx - a[0]) * .55 + "px), calc(-50% + " + ((ty - a[1]) * .55 - 46) + "px)) scale(1)", opacity: 1, offset: .62 },
      { transform: "translate(calc(-50% + " + (tx - a[0]) + "px), calc(-50% + " + (ty - a[1]) + "px)) scale(.7)", opacity: 0 }
    ], { duration: 1100, easing: "cubic-bezier(.4,.1,.2,1)" });
    await wait(950);
    tk.remove(); addItem(p, when); total++; cnt.textContent = total; cnt.classList.remove("bump"); void cnt.offsetWidth; cnt.classList.add("bump");
    await wait(1500);
    beam.setAttribute("class", "gone"); glow.setAttribute("class", "gone"); orb.classList.remove("on");
    await wait(450); cur = null; beam.setAttribute("d", ""); glow.setAttribute("d", ""); setB(k, "");
    n++; await wait(350); cycle();
  }
  cycle();
})();
