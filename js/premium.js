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
      var g = el("g", { "data-c": p.c.id, class: "light " + p.state + (own === p.c.id ? " own" : "") + " d" + (i % 8) }, svg);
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
  /* Une lumière quitte le bas de l'écran et va allumer la communauté dont le rapport vient d'arriver. */
  function celebrate(o) {
    var old = document.querySelector(".arrival"); if (old) old.remove();
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var before = {}; Object.keys(o.sent).forEach(function (k) { if (o.arrived.indexOf(k) < 0) before[k] = true; });
    var box = document.createElement("div"); box.className = "arrival";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", o.title + " : " + o.text);
    var svg = constellation(o.communities, before, o.own);
    var title = document.createElement("h2"); title.textContent = o.title;
    var who = document.createElement("p"); who.className = "who"; who.textContent = o.text;
    var note = document.createElement("p"); note.className = "note"; note.textContent = o.note;
    var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Continuer";
    var back = document.activeElement;
    function close() { document.removeEventListener("keydown", key); box.remove(); if (back && back.isConnected) back.focus(); }
    function key(e) { if (e.key === "Escape") close(); else if (e.key === "Tab") { e.preventDefault(); btn.focus(); } }
    btn.addEventListener("click", close); document.addEventListener("keydown", key);
    box.append(svg, title, who, note, btn);
    document.body.appendChild(box); sky(box); btn.focus();

    function ignite(g) {
      var core = g.querySelector(".core"), x = +core.getAttribute("cx"), y = +core.getAttribute("cy");
      g.setAttribute("class", "light lit arrived" + (o.own ? " own" : ""));
      if (!g.querySelector(".halo")) g.insertBefore(el("circle", { cx: x, cy: y, r: 19, class: "halo" }), core);
      el("circle", { cx: x, cy: y, r: 12, class: "wave" }, g);
      var len = Math.hypot(x, y) || 1;
      svg.insertBefore(el("line", { x1: x / len * 52, y1: y / len * 52, x2: x, y2: y, class: "thread" }), svg.querySelector(".light"));
      var count = svg.querySelector(".count"), cap = svg.querySelector(".cap");
      if (o.own) { count.textContent = "\u2713"; cap.textContent = "transmis"; }
      else count.textContent = svg.querySelectorAll(".light.lit").length + "/" + o.communities.length;
    }
    o.arrived.filter(function (id, i) { return o.arrived.indexOf(id) === i; }).forEach(function (id, i) {
      var g = [].filter.call(svg.querySelectorAll("[data-c]"), function (n) { return n.getAttribute("data-c") === String(id); })[0];
      if (!g) return;
      if (still) { ignite(g); return; }
      var core = g.querySelector(".core"), x = +core.getAttribute("cx"), y = +core.getAttribute("cy");
      var trail = [0, 1, 2, 3, 4, 5].map(function (k) { return el("circle", { r: 7 - k, class: "comet", opacity: 0 }, svg); });
      var start = null, wait = 450 + i * 280, dur = 1100;
      (function step(t) {
        if (!box.isConnected) return;
        if (start === null) start = t;
        var p = (t - start - wait) / dur;
        trail.forEach(function (c, k) {
          var q = Math.max(0, Math.min(1, p - k * .045)), e = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2, m = 1 - e;
          c.setAttribute("cx", 2 * m * e * (-x * .6) + e * e * x);
          c.setAttribute("cy", m * m * 210 + 2 * m * e * 40 + e * e * y);
          c.setAttribute("opacity", p > 0 && p < 1 ? 1 - k * .16 : 0);
        });
        if (p < 1) { requestAnimationFrame(step); return; }
        trail.forEach(function (c) { c.remove(); }); ignite(g);
      })(performance.now());
    });
  }
  window.TTPremium = { celebrate: celebrate, rays: rays, welcome: welcome, constellation: constellation, sky: sky };
})();
