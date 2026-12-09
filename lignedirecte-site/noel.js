/* LigneDirecte : mode Noël. Actif tout seul du 1er décembre au 5 janvier, coupé le reste de l'année.
   Le visiteur peut l'éteindre avec le bouton en bas à gauche (choix gardé sur son appareil). */
(function () {
  var d = new Date(), m = d.getMonth(), season = m === 11 || (m === 0 && d.getDate() <= 5);
  var force = /[?&]noel=1/.test(location.search);
  if (!season && !force) return;
  var off = false; try { off = localStorage.getItem("noel") === "off"; } catch (e) {}
  function ready(f) { document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", f) : f(); }

  // Le bouton pour allumer ou éteindre
  ready(function () {
    var b = document.createElement("button"); b.className = "noel-toggle"; b.type = "button";
    b.textContent = off ? "❄ Rallumer Noël" : "❄ Éteindre Noël";
    b.addEventListener("click", function () { try { localStorage.setItem("noel", off ? "on" : "off"); } catch (e) {} location.reload(); });
    document.body.appendChild(b);
  });
  if (off) return;

  window.NOEL = true; document.documentElement.classList.add("noel");
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var HAT = '<svg viewBox="0 0 60 52" aria-hidden="true"><path d="M9 40C11 20 22 6 38 5c9 0 15 7 17 17l-8 2c-2-7-6-10-11-9 4 7 7 16 8 25z" fill="#D92D20"/><path d="M38 5c9 0 15 7 17 17l-8 2c-2-7-6-10-11-9z" fill="#B42318"/><rect x="4" y="36" width="45" height="12" rx="6" fill="#fff"/><circle cx="52" cy="25" r="6.5" fill="#fff"/></svg>';
  function hat(target, cls) { if (!target) return; var s = document.createElement("x-hat"); s.className = "noel-hat " + cls; s.innerHTML = HAT; target.appendChild(s); }

  ready(function () {
    // Bonnets : logo du menu, sphère de l'animation, photo d'Augustin, nom géant du pied de page
    hat(document.querySelector(".top .logo"), "h-logo");
    hat(document.getElementById("scorb"), "h-orb");
    hat(document.querySelector(".quote .sig"), "h-me");
    hat(document.querySelector(".wordmark span"), "h-word");

    // Petit mot de saison au-dessus du titre
    var h1 = document.querySelector(".hero h1");
    if (h1) { var k = document.createElement("span"); k.className = "noel-kicker"; k.textContent = "🎄 Joyeuses fêtes · nous décrochons aussi en décembre"; h1.parentNode.insertBefore(k, h1); }

    // Guirlande lumineuse en haut de page
    var g = document.createElement("div"); g.className = "noel-garland"; g.setAttribute("aria-hidden", "true"); document.body.insertBefore(g, document.body.firstChild);
    var COL = ["#E5484D", "#F5B800", "#12B76A", "#2D5BFF", "#FFFFFF"];
    function garland() {
      var W = document.documentElement.clientWidth, seg = W < 700 ? 130 : 190, n = Math.ceil(W / seg), sag = 30, path = "M0 6", bulbs = "", q = 0;
      for (var i = 0; i < n; i++) {
        var x0 = i * seg, x1 = x0 + seg; path += " Q " + (x0 + seg / 2) + " " + (6 + sag * 2) + " " + x1 + " 6";
        for (var t = .14; t < 1; t += .18) { var x = x0 + seg * t, y = 6 + sag * 2 * 2 * t * (1 - t), c = COL[q % COL.length];
          bulbs += '<g class="bulb" style="animation-delay:' + (-(q * .37 % 2.4)).toFixed(2) + 's;color:' + c + '"><rect x="' + (x - 2.5) + '" y="' + (y - 1) + '" width="5" height="5" rx="1" fill="#3B332D"/><ellipse cx="' + x + '" cy="' + (y + 10) + '" rx="5.5" ry="7.5" fill="currentColor"/></g>'; q++; }
      }
      g.innerHTML = '<svg width="' + W + '" height="90" viewBox="0 0 ' + W + ' 90"><path d="' + path + '" fill="none" stroke="#3B332D" stroke-width="1.6"/>' + bulbs + "</svg>";
    }
    garland(); addEventListener("resize", garland);

    // Le traîneau qui traverse le ciel
    if (!reduce) { var s = document.createElement("div"); s.className = "noel-sleigh"; s.setAttribute("aria-hidden", "true"); s.innerHTML = "<i>✨</i><i>✨</i><i>✨</i><span>🦌🦌🦌🛷🎅</span>"; document.body.appendChild(s); }

    // La neige
    if (reduce) return;
    var cv = document.createElement("canvas"); cv.className = "noel-snow"; cv.setAttribute("aria-hidden", "true"); document.body.appendChild(cv);
    var ctx = cv.getContext("2d"), W = 0, H = 0, dpr = 1, flakes = [], wind = 0, mx = .5;
    function size() { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var want = Math.round(Math.min(110, W / 13)); while (flakes.length < want) flakes.push(mk(true)); flakes.length = want; }
    function mk(any) { var z = Math.random(); return { x: Math.random() * (W || innerWidth), y: any ? Math.random() * (H || innerHeight) : -10, r: 1.2 + z * 3, v: .35 + z * 1.1, p: Math.random() * 6.28, z: z }; }
    size(); addEventListener("resize", size);
    addEventListener("pointermove", function (e) { mx = e.clientX / innerWidth; });
    (function loop(t) {
      requestAnimationFrame(loop); if (document.hidden) return;
      ctx.clearRect(0, 0, W, H); wind += ((mx - .5) * 1.6 - wind) * .02;
      for (var i = 0; i < flakes.length; i++) { var f = flakes[i];
        f.y += f.v; f.x += Math.sin(t / 900 + f.p) * .35 + wind * (.4 + f.z);
        if (f.y > H + 8) { flakes[i] = mk(false); continue; } if (f.x < -8) f.x = W + 8; if (f.x > W + 8) f.x = -8;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fillStyle = "rgba(255,255,255," + (.75 + f.z * .25) + ")"; ctx.fill();
        ctx.lineWidth = .8; ctx.strokeStyle = "rgba(120,105,88," + (.16 + f.z * .14) + ")"; ctx.stroke(); }
    })(0);
  });
})();
