/* Habillage « premium » : rosace des huit communautés et accueil après connexion. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  /* Huit rayons, un par communauté, autour du sceau du district. */
  function rays() {
    var svg = el("svg", { class: "rays", viewBox: "-200 -200 400 400", "aria-hidden": "true", focusable: "false" });
    [118, 150, 186].forEach(function (r, i) { el("circle", { r: r, class: "orbit o" + i }, svg); });
    for (var i = 0; i < 8; i++) {
      var g = el("g", { transform: "rotate(" + (i * 45 + 22.5) + ")" }, svg);
      el("path", { class: "beam b" + i, d: "M0 -112 L-13 -230 L13 -230 Z" }, g);
      el("circle", { class: "star s" + i, cx: "0", cy: "-150", r: "4.5" }, g);
    }
    return svg;
  }
  function welcome(text) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var o = document.createElement("div");
    o.className = "welcome"; o.setAttribute("aria-hidden", "true");
    var stage = document.createElement("div"); stage.className = "stage"; stage.appendChild(rays());
    var seal = document.createElement("img"); seal.className = "seal"; seal.src = "icons/logo.png"; seal.alt = ""; stage.appendChild(seal);
    var t = document.createElement("p"); t.textContent = text;
    var s = document.createElement("small"); s.textContent = "District de Tala-Tala";
    o.append(stage, t, s);
    function close() { o.classList.add("out"); setTimeout(function () { o.remove(); }, 500); }
    o.addEventListener("click", close);
    document.body.appendChild(o);
    sky(o);
    setTimeout(close, 2300);
  }
  /* La constellation du district : une lumière par communauté.
     sent : identifiants des communautés qui ont transmis ; own : limite l'état connu à cette communauté. */
  function constellation(comms, sent, own) {
    var n = comms.length, lit = 0;
    var svg = el("svg", { class: "constellation", viewBox: "-200 -168 400 336", role: "img" });
    [58, 100].forEach(function (r) { el("circle", { r: r, class: "ring" }, svg); });
    var pts = comms.map(function (c, i) {
      var a = (i / n) * 2 * Math.PI - Math.PI / 2;
      return { c: c, x: Math.cos(a) * 100, y: Math.sin(a) * 100, a: a,
        state: own && c.id !== own ? "other" : sent[c.id] ? "lit" : "wait" };
    });
    pts.forEach(function (p, i) {
      if (p.state === "lit") { lit++; el("line", { x1: Math.cos(p.a) * 52, y1: Math.sin(p.a) * 52, x2: p.x, y2: p.y, class: "thread d" + (i % 8) }, svg); }
    });
    pts.forEach(function (p, i) {
      var g = el("g", { class: "light " + p.state + (own === p.c.id ? " own" : "") + " d" + (i % 8) }, svg);
      if (p.state === "lit") el("circle", { cx: p.x, cy: p.y, r: 19, class: "halo" }, g);
      el("circle", { cx: p.x, cy: p.y, r: 8, class: "core" }, g);
      var cos = Math.cos(p.a), sin = Math.sin(p.a), side = Math.abs(cos) < 0.3 ? "middle" : cos > 0 ? "start" : "end";
      var t = el("text", { x: p.x + cos * 20, y: p.y + sin * 26 + 5, "text-anchor": side }, g);
      t.textContent = p.c.name;
    });
    var big = el("text", { x: 0, y: 4, "text-anchor": "middle", class: "count" }, svg);
    var sm = el("text", { x: 0, y: 24, "text-anchor": "middle", class: "cap" }, svg);
    if (own) { var ok = !!sent[own]; big.textContent = ok ? "✓" : "…"; sm.textContent = ok ? "transmis" : "attendu"; }
    else { big.textContent = lit + "/" + n; sm.textContent = "transmis"; }
    svg.setAttribute("aria-label", own ? "Rapport de votre communauté " + (sent[own] ? "transmis" : "attendu")
      : lit + " communautés sur " + n + " ont transmis le dernier rapport");
    return svg;
  }
  /* Poussière de lumière qui monte sur l'écran de connexion et l'accueil animé. */
  function sky(host) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var c = document.createElement("canvas"); c.className = "sky"; c.setAttribute("aria-hidden", "true");
    var ctx = c.getContext && c.getContext("2d"); if (!ctx) return;
    host.prepend(c);
    var dots = [];
    for (var i = 0; i < 70; i++) dots.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.7 + .4, v: Math.random() * .00045 + .0001, p: Math.random() * 6.3, g: i % 6 === 0 });
    var seen = false;
    (function frame(t) {
      if (c.isConnected) seen = true; else if (seen) return;
      var w = c.clientWidth, ht = c.clientHeight;
      if (c.width !== w || c.height !== ht) { c.width = w; c.height = ht; }
      ctx.clearRect(0, 0, w, ht);
      dots.forEach(function (d) {
        d.y -= d.v; if (d.y < 0) d.y = 1;
        ctx.globalAlpha = .25 + .55 * Math.abs(Math.sin((t || 0) / 1400 + d.p));
        ctx.fillStyle = d.g ? "#ffd27a" : "#cfe9ff";
        ctx.beginPath(); ctx.arc(d.x * w, d.y * ht, d.r, 0, 7); ctx.fill();
      });
      requestAnimationFrame(frame);
    })();
  }
  window.TTPremium = { rays: rays, welcome: welcome, constellation: constellation, sky: sky };
})();
