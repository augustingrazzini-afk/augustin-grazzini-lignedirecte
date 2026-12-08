/* LigneDirecte : animations du site (démonstration en direct, chiffres, cartes, apparitions). Aucune donnée réelle. */
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };
  var y = $("y"); if (y) y.textContent = new Date().getFullYear();

  // Barre de progression de lecture : « la ligne » en haut de page.
  var prog = $("prog");
  function onScroll() {
    var max = document.documentElement.scrollHeight - innerHeight;
    if (prog) prog.style.transform = "scaleX(" + (max > 0 ? Math.min(1, scrollY / max) : 0) + ")";
  }
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // Cartes d'objections à retourner.
  document.querySelectorAll(".obj").forEach(function (b) {
    b.addEventListener("click", function () { b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true"); });
  });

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
  var els = document.querySelectorAll(".rv, [data-count]");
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

  // ===== Démonstration : nous appelons, nous convainquons, vous recevez =====
  var demo = $("demo"); if (!demo) return;
  var lines = $("dlines"), wave = $("dwave"), bubs = $("dbubs"), who = $("dwho"), timer = $("dtimer"), cal = $("dcal"), rdv = $("drdv"), calls = $("dcalls");
  var P = [
    ["CM", "Claire Martin", "DAF · Industrie"], ["JR", "Julien Roche", "DSI · Logistique"], ["NB", "Nadia Benali", "CEO · Éditeur SaaS"],
    ["ML", "Marc Lefèvre", "Dir. des opérations"], ["SD", "Sophie Durand", "Dir. des achats"], ["TP", "Thomas Petit", "DG · ETI industrielle"],
    ["LG", "Laura Garcia", "Dir. commerciale"], ["AB", "Antoine Bernard", "CFO · Services"], ["EM", "Emma Moreau", "DSI · Distribution"],
    ["HC", "Hugo Caron", "CEO · PME"], ["IR", "Inès Renard", "Dir. supply chain"], ["PV", "Paul Vidal", "DG · Négoce"]
  ];
  var T = [
    [["us", "Bonjour, je vous appelle à froid : 30 secondes ?"], ["them", "Allez-y, je vous écoute."], ["us", "Parfait, jeudi 10 h. Je vous envoie l'invitation."]],
    [["us", "Comment ça se passe chez vous aujourd'hui ?"], ["them", "Justement, c'est un vrai sujet en ce moment."], ["us", "Je vous propose mardi 14 h 30 avec notre expert."]],
    [["them", "Envoyez-moi plutôt un mail."], ["us", "Bien sûr ! Votre fruit préféré, pour l'objet du mail ?"], ["them", "(rires) Bon, 15 minutes vendredi alors."]]
  ];
  var SLOTS = [[0, 0, "10:00"], [1, 1, "14:30"], [3, 0, "09:15"], [2, 2, "16:00"], [4, 0, "11:00"], [1, 0, "09:30"], [3, 2, "15:00"]];
  var ST = { dial: "Compose…", ring: "Sonne…", vm: "Messagerie", no: "Absent", ok: "Décroché", won: "RDV posé" };

  var i, cells = [];
  for (i = 0; i < 15; i++) { var c = document.createElement("span"); c.className = "cell"; cal.appendChild(c); cells.push(c); }
  for (i = 0; i < 34; i++) { var b = document.createElement("i"); b.style.animationDelay = (-(i * 137 % 900)) + "ms"; b.style.setProperty("--h", (30 + (i * 53 % 70)) + "%"); wave.appendChild(b); }

  function row(p) {
    var r = document.createElement("div"); r.className = "ln";
    r.innerHTML = '<span class="av"></span><span class="nm"><b></b><span></span></span><span class="st"></span>';
    r.children[0].textContent = p[0]; r.querySelector("b").textContent = p[1]; r.querySelector(".nm span").textContent = p[2];
    return r;
  }
  function setSt(r, k) { r.className = "ln s-" + k; r.querySelector(".st").textContent = ST[k]; }
  function fmt(s) { return "00:" + String(s).padStart(2, "0"); }
  function fill(n, p) {
    var s = SLOTS[n % SLOTS.length], cell = cells[s[1] * 5 + s[0]];
    cell.className = "cell on"; cell.innerHTML = "<b></b><span></span>"; cell.firstChild.textContent = p[0]; cell.lastChild.textContent = s[2];
  }

  if (reduce) { // version fixe, sans animation
    [0, 1, 2, 3].forEach(function (k) { var r = row(P[k]); lines.appendChild(r); setSt(r, k === 1 ? "won" : k === 3 ? "ring" : "vm"); });
    who.innerHTML = '<span class="av">JR</span><span><b>Julien Roche</b><span>DSI · Logistique</span></span>';
    T[0].forEach(function (m) { var d = document.createElement("p"); d.className = "bub " + m[0]; d.textContent = m[1]; bubs.appendChild(d); });
    fill(0, P[0]); fill(1, P[1]); fill(2, P[2]); rdv.textContent = "3"; return;
  }

  var visible = true, n = 0, total = 0, nCalls = 128;
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(demo);
  function wait(ms) { return new Promise(function (res) { (function tick() { (visible && !document.hidden) ? setTimeout(res, ms) : setTimeout(tick, 400); })(); }); }

  async function cycle() {
    var set = [0, 1, 2, 3].map(function (k) { return P[(n * 4 + k) % P.length]; }), win = n % 4, tr = T[n % T.length];
    lines.innerHTML = ""; var rows = set.map(function (p) { var r = row(p); lines.appendChild(r); setSt(r, "dial"); return r; });
    await wait(700);
    rows.forEach(function (r) { setSt(r, "ring"); }); nCalls += 4; calls.textContent = nCalls;
    await wait(1300);
    for (var k = 0; k < 4; k++) { if (k !== win) { setSt(rows[k], (k + n) % 2 ? "vm" : "no"); await wait(260); } }
    setSt(rows[win], "ok");
    who.innerHTML = '<span class="av"></span><span><b></b><span></span></span>';
    who.children[0].textContent = set[win][0]; who.querySelector("b").textContent = set[win][1]; who.querySelector("span span").textContent = set[win][2];
    who.classList.add("on"); wave.classList.add("on");
    var sec = 0, tm = setInterval(function () { if (visible) timer.textContent = fmt(++sec); }, 1000);
    for (var m = 0; m < tr.length; m++) {
      await wait(m ? 1500 : 600);
      var d = document.createElement("p"); d.className = "bub " + tr[m][0]; d.textContent = tr[m][1]; bubs.appendChild(d);
    }
    await wait(1300);
    clearInterval(tm); wave.classList.remove("on"); setSt(rows[win], "won");
    fill(total, set[win]); total++; rdv.textContent = total; rdv.classList.remove("bump"); void rdv.offsetWidth; rdv.classList.add("bump");
    await wait(2200);
    bubs.innerHTML = ""; who.classList.remove("on"); timer.textContent = "00:00";
    who.innerHTML = '<span class="av">··</span><span><b>En attente d\'un décroché</b><span>Ligne directe du décideur</span></span>';
    n++;
    if (total >= SLOTS.length) { await wait(1500); cells.forEach(function (c) { c.className = "cell"; c.innerHTML = ""; }); total = 0; rdv.textContent = "0"; }
    cycle();
  }
  cycle();
})();
